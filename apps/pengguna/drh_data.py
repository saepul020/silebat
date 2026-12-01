from django.utils import translation
from django.utils.formats import date_format

from .models import Pelatihan


def get_drh_data(user):
    return {
        'pendidikan': user.pendidikan.all(),
        'karir': user.riwayat_karir.all(),
        'pelatihan': Pelatihan.objects.filter(peserta__user=user).order_by('-tanggal_mulai', '-pk'),
        'portofolio': user.portofolio.all(),
    }


def get_drh_personal(user, profile):
    with translation.override('id'):
        birth = ', '.join(part for part in (
            getattr(profile, 'tempat_lahir', ''),
            date_format(profile.tanggal_lahir, 'd F Y') if profile and profile.tanggal_lahir else '',
        ) if part)
    return [
        ('Nama Lengkap', user.get_full_name() or user.username),
        ('NIP / NIK', user.nip), ('Tempat, Tanggal Lahir', birth),
        ('Jenis Kelamin', profile.get_jenis_kelamin_display() if profile else ''),
        ('Email', user.email), ('Nomor Handphone', user.no_hp),
        ('Jabatan', getattr(profile, 'jabatan', '')),
        ('Alamat', getattr(profile, 'alamat', '')),
    ]
