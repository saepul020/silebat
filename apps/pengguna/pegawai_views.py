from django.contrib.auth.decorators import login_required
from django.db.models import Value
from django.db.models.functions import Concat
from django.shortcuts import get_object_or_404, render
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

from apps.core.list_pagination import normalize_search, paginate_list
from .drh_data import get_drh_data, get_drh_personal
from .drh_views import drh_response
from .forms import DrhForm
from .models import Pelatihan, User


@login_required
@require_GET
@never_cache
def cari(request):
    query = normalize_search(request.GET.get('q'))
    users = User.objects.select_related('profile', 'profile__nama_tim').annotate(
        nama=Concat('first_name', Value(' '), 'last_name'),
    ).order_by('first_name', 'last_name', 'username', 'pk')
    context = paginate_list(
        request, users if query else users.none(), search_fields=('nama', 'username', 'nip'),
    )
    return render(request, 'pengguna/pegawai_list.html', context)


@login_required
@require_GET
@never_cache
def detail(request, pk):
    user = get_object_or_404(User.objects.select_related('profile'), pk=pk)
    profile = getattr(user, 'profile', None)
    data = {key: list(rows) for key, rows in get_drh_data(user).items()}
    return render(request, 'pengguna/pegawai_detail.html', {
        'pegawai': user, 'profile': profile, 'personal': get_drh_personal(user, profile),
        'data': data, 'training_groups': [
            (category, [row for row in data['pelatihan'] if row.kategori_kegiatan == category])
            for category, _ in Pelatihan.KATEGORI_CHOICES
        ],
        'drh_form': DrhForm(user=user), 'search_query': normalize_search(request.GET.get('q')),
    })


@login_required
@require_GET
@never_cache
def download(request, pk):
    user = get_object_or_404(User, pk=pk)
    return drh_response(request, user)
