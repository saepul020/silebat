from datetime import date

from django.test import Client, TestCase
from django.urls import reverse

from apps.master_data.models import PeralatanLaboratorium, StatusBarangChoices
from apps.pengguna.models import Role, User

from .models import (
    PeminjamanPeralatanLaboratorium, PeminjamanRequest, ReturnStepChoices, StepChoices,
)


class HapusPeminjamanTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='hapus-admin')
        role, _ = Role.objects.get_or_create(nama='Super Admin')
        profile = self.admin.safe_profile
        profile.role = role
        profile.save(update_fields=['role'])
        self.user = User.objects.create_user(username='hapus-user')
        self.obj = PeminjamanRequest.objects.create(
            peminjam=self.user, nama_peminjam='Peminjam Uji',
            tanggal_mulai=date(2026, 7, 1), tanggal_selesai=date(2026, 7, 2),
            current_step=StepChoices.APPROVED,
        )
        self.url = reverse('peminjaman:hapus', args=[self.obj.pk])
        self.client.force_login(self.admin)

    def test_admin_pages_share_confirmation_without_browser_prompt(self):
        for route, step, return_step in (
            ('peminjaman:detail', StepChoices.APPROVED, ReturnStepChoices.NONE),
            ('peminjaman:pengembalian', StepChoices.APPROVED, ReturnStepChoices.NONE),
            ('peminjaman:laporan_detail', StepChoices.APPROVED, ReturnStepChoices.COMPLETED),
            ('verifikasi:detail', StepChoices.APPROVED, ReturnStepChoices.TEKNISI_VERIFICATION),
        ):
            with self.subTest(route=route):
                PeminjamanRequest.objects.filter(pk=self.obj.pk).update(
                    current_step=step, return_current_step=return_step,
                )
                response = self.client.get(reverse(route, args=[self.obj.pk]))
                self.assertContains(response, 'data-delete-url="' + self.url + '"')
                self.assertContains(response, 'id="peminjamanDeleteForm"', count=1)
                self.assertNotContains(response, 'data-confirm-submit')

    def test_regular_user_cannot_see_delete_or_delete_by_post(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse('peminjaman:detail', args=[self.obj.pk]))
        self.assertNotContains(response, 'id="peminjamanDeleteForm"')
        self.assertNotContains(response, 'data-delete-url="' + self.url + '"')
        self.assertRedirects(self.client.post(self.url), reverse('dashboard:index'))
        self.assertTrue(PeminjamanRequest.objects.filter(pk=self.obj.pk).exists())

    def test_get_and_post_without_csrf_do_not_delete(self):
        self.assertRedirects(
            self.client.get(self.url), reverse('peminjaman:detail', args=[self.obj.pk]),
        )
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.admin)
        self.assertEqual(client.post(self.url).status_code, 403)
        self.assertTrue(PeminjamanRequest.objects.filter(pk=self.obj.pk).exists())

    def test_confirmed_admin_delete_releases_allocated_stock(self):
        item = PeralatanLaboratorium.objects.create(
            nama_barang='Alat Uji', tipe_merek_barang='Tipe A', jenis_barang='Alat',
            status_barang=StatusBarangChoices.NON_BMN, kode_laboratorium='HAPUS-001',
            volume=2, volume_dipinjam=1, lokasi_barang='Lab',
        )
        PeminjamanPeralatanLaboratorium.objects.create(
            pengajuan=self.obj, barang=item, volume=1,
        )
        PeminjamanRequest.objects.filter(pk=self.obj.pk).update(aset_sudah_dialokasikan=True)
        response = self.client.post(self.url)
        self.assertRedirects(response, reverse('peminjaman:list'))
        self.assertFalse(PeminjamanRequest.objects.filter(pk=self.obj.pk).exists())
        item.refresh_from_db()
        self.assertEqual(item.volume_dipinjam, 0)
