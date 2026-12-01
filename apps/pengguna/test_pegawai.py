from datetime import date
from html import unescape
from unittest.mock import patch

from django.test import TestCase
from django.urls import reverse
from reportlab.platypus import BaseDocTemplate

from .models import Pelatihan, Pendidikan, PesertaPelatihan, Portofolio, Role, User
from .test_drh import story_text


class PegawaiTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='petugas', first_name='Petugas Rahasia')
        profile = self.admin.safe_profile
        profile.role = Role.objects.get_or_create(nama='Super Admin')[0]
        profile.save()
        self.user = User.objects.create_user(
            username='pegawai', first_name='Nadia', last_name='Rahma', nip='198004201234567890',
        )
        profile = self.user.safe_profile
        profile.tempat_lahir = 'Ciamis'
        profile.tanggal_lahir = date(2000, 4, 20)
        profile.save()
        self.other = User.objects.create_user(username='lain', first_name='Data Orang Lain')
        self.client.force_login(self.admin)
        self.search = reverse('pengguna:pegawai_cari')
        self.detail = reverse('pengguna:pegawai_detail', args=[self.user.pk])
        self.download = reverse('pengguna:pegawai_drh', args=[self.user.pk])

    def test_search_is_explicit_and_matches_full_name_or_nip_nik(self):
        response = self.client.get(self.search)
        self.assertEqual(response.context['total_count'], 0)
        self.assertNotContains(response, self.detail)
        self.assertContains(response, 'Masukkan nama atau NIP / NIK untuk mulai mencari')
        for query in ('nadia', 'Rahma', '  Nadia   Rahma  ', '198004201234567890', '123456'):
            with self.subTest(query=query):
                response = self.client.get(self.search, {'q': query})
                self.assertEqual(list(response.context['items']), [self.user])
                self.assertContains(response, self.detail)
        response = self.client.get(self.search, {'q': 'tidak terdaftar'})
        self.assertContains(response, 'Data pegawai tidak ditemukan.')

    def test_search_pagination_preserves_query(self):
        for number in range(12):
            User.objects.create_user(username=f'hasil-{number}', first_name='Hasil Pencarian')
        response = self.client.get(self.search, {'q': 'Hasil', 'page': '2'})
        self.assertEqual(response.context['total_count'], 12)
        self.assertEqual(len(response.context['items']), 2)
        self.assertIn('q=Hasil&entries=10&page=1', unescape(response.content.decode()))

    def test_all_authenticated_accounts_can_search_view_and_download(self):
        for role in (None, 'Super Admin', 'User', 'Admin Lab', 'Teknisi Lab', 'Kepala Lab', 'Pimpinan'):
            profile = self.other.safe_profile
            profile.role = Role.objects.get_or_create(nama=role)[0] if role else None
            profile.save()
            self.client.force_login(self.other)
            for url in (self.search, self.detail, self.download):
                with self.subTest(role=role, url=url):
                    response = self.client.get(url, {'q': 'Nadia'})
                    self.assertEqual(response.status_code, 200)
                    if url == self.download:
                        self.assertTrue(b''.join(response.streaming_content).startswith(b'%PDF-'))
                    else:
                        self.assertContains(response, 'Nadia Rahma')
            self.assertContains(self.client.get(reverse('pengguna:data')), 'Cari Data Pegawai')

    def test_anonymous_accounts_must_login_for_every_endpoint(self):
        self.client.logout()
        for url in (self.search, self.detail, self.download):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 302)
            self.assertTrue(response.url.startswith(reverse('login')))

    def test_employee_access_does_not_grant_account_management(self):
        self.client.force_login(self.other)
        for url in (reverse('pengguna:daftar'), reverse('pengguna:edit', args=[self.user.pk])):
            response = self.client.get(url)
            self.assertRedirects(response, reverse('dashboard:index'), fetch_redirect_response=False)
        response = self.client.get(self.search, {'q': 'Nadia'})
        self.assertContains(response, 'Cari Data Pegawai')
        self.assertNotContains(response, 'href="' + reverse('pengguna:daftar') + '"')

    def test_only_get_is_allowed_and_missing_users_return_404(self):
        for url in (self.search, self.detail, self.download):
            self.assertEqual(self.client.post(url).status_code, 405)
        for route in ('pegawai_detail', 'pegawai_drh'):
            self.assertEqual(self.client.get(reverse('pengguna:' + route, args=[999999])).status_code, 404)

    def test_detail_shows_all_empty_sections_without_signature(self):
        response = self.client.get(self.detail)
        self.assertContains(response, 'Cari Data Pegawai')
        for heading in ('A. Data Pribadi', 'B. Data Pendidikan', 'C. Riwayat Karir',
                        'D. Data Pelatihan / Diklat / Workshop / Seminar', 'E. Portofolio Proyek &amp; Kegiatan'):
            self.assertContains(response, heading)
        for empty in ('pendidikan', 'riwayat karir', 'diklat', 'pelatihan', 'seminar', 'workshop'):
            self.assertContains(response, empty)
        self.assertContains(response, 'Ciamis, 20 April 2000')
        self.assertContains(response, 'Download DRH')
        self.assertContains(response, f'action="{self.download}"')
        self.assertContains(response, 'Foto Profil belum tersedia')
        self.assertNotContains(response, 'Hormat saya,')
        self.assertNotContains(response, 'Tanda Tangan')
        self.assertEqual(response.context['drh_form']['bagian'].value(), [])
        self.assertIn('no-store', response['Cache-Control'])

    def test_detail_uses_training_membership_and_escapes_data(self):
        training = Pelatihan.objects.create(
            user=self.other, nama_pelatihan='Kegiatan Bersama', kategori_kegiatan='Seminar',
            tipe_pelatihan=Pelatihan.TIPE_INTERNAL, jenis_pelatihan=Pelatihan.JENIS_LABORATORIUM,
            tanggal_mulai=date(2026, 1, 1), tanggal_selesai=date(2026, 1, 2), lokasi_pelatihan='Bandung',
        )
        PesertaPelatihan.objects.create(pelatihan=training, user=self.user)
        training.pk = None
        training.nama_pelatihan = 'Kegiatan Pribadi Lain'
        training.save()
        Portofolio.objects.create(user=self.other, nama='Proyek Rahasia Lain', lokasi='Bandung', tahun=2026)
        Portofolio.objects.create(user=self.user, nama='<script>proyek</script>', lokasi='Ciamis', tahun=2026,
                                 uraian=['<b>Tugas</b>'])
        response = self.client.get(self.detail)
        self.assertContains(response, 'Kegiatan Bersama')
        self.assertNotContains(response, 'Kegiatan Pribadi Lain')
        self.assertNotContains(response, 'Proyek Rahasia Lain')
        self.assertContains(response, '&lt;script&gt;proyek&lt;/script&gt;')
        self.assertContains(response, '&lt;b&gt;Tugas&lt;/b&gt;')

    def test_missing_profile_still_displays_all_sections(self):
        self.user.safe_profile.delete()
        response = self.client.get(self.detail)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Nadia Rahma')
        self.assertContains(response, 'Foto Profil belum tersedia')

    def test_download_uses_selected_employee_and_existing_drh_options(self):
        Pendidikan.objects.create(user=self.user, tingkat='Sarjana (S1)', lokasi='Dalam Negeri',
                                  lembaga='Universitas Pegawai', tanggal_lulus=date(2020, 1, 1),
                                  jenis_nilai='IPK', nilai=3.5)
        output = []
        original = BaseDocTemplate.build

        def build(doc, story, **kwargs):
            output.extend(story_text(story))
            return original(doc, story, **kwargs)

        with patch('apps.pengguna.drh_pdf.BaseDocTemplate.build', build):
            response = self.client.get(self.download, {
                'bagian': ['pendidikan'], 'user': self.admin.pk,
                'lokasi': 'Jakarta', 'tanggal': '01 Des 2026',
            })
        self.assertEqual(response.status_code, 200)
        self.assertTrue(b''.join(response.streaming_content).startswith(b'%PDF-'))
        self.assertIn('DRH-nadia-rahma.pdf', response['Content-Disposition'])
        for value in ('Nadia Rahma', 'Universitas Pegawai', 'Jakarta, 1 Desember 2026', 'Hormat saya,'):
            self.assertIn(value, output)
        self.assertNotIn('Petugas Rahasia', output)
        self.assertEqual(self.client.get(self.download, {'tanggal': '31 Feb 2026'}).status_code, 400)
        self.assertEqual(self.client.get(self.download, {'bagian': ['invalid']}).status_code, 400)

    def test_search_query_is_normalized_and_escaped(self):
        response = self.client.get(self.search, {'q': 'x' * 200})
        self.assertEqual(len(response.context['search_query']), 100)
        response = self.client.get(self.search, {'q': '<script>alert(1)</script>'})
        self.assertNotContains(response, '<script>alert(1)</script>')
        self.assertContains(response, '&lt;script&gt;alert(1)&lt;/script&gt;')
