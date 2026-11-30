import shutil, os, zipfile, sys, hashlib

appdata_dir = os.environ.get('APPDATA') or r'C:\Users\Administrator\AppData\Roaming'
fusion_script_dir = os.path.join(appdata_dir, r'Autodesk\Autodesk Fusion 360\API\Scripts\Xuat_IGS_Va_Toi_Uu_Phoi')
toiuu_phoi_dir = r'C:\Users\Administrator\toiuu-phoi'
dist_dir = os.path.join(toiuu_phoi_dir, 'dist')

STALE_WMS_PAGES = [
    'admin', 'projects', 'inventory', 'vouchers',
    'purchasing', 'delivery', 'reports', 'cnc', 'nesting'
]
STALE_WMS_JS = [
    'supabaseClient.js', 'qr-scanner.js', 'project-bom.js',
    'inventory-smart.js', 'shared-ui.js',
    'index/auth-roles.js', 'index/cloud-sync.js', 'index/project-manager.js',
    'index/project-modals.js', 'index/warehouse-dispatch.js'
]

ROOT_WEB_FILES = [
    'index.html',
    'toi-uu-engine.js',
    'logo_an_binh.jpg',
    'manifest.json',
    'sw.js',
    'CNAME',
    '.nojekyll',
]


def sha256_short(fp):
    if not os.path.isfile(fp):
        return None
    h = hashlib.sha256()
    with open(fp, 'rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()[:12]


def clean_stale_wms_from_dir(target_dir):
    for page in STALE_WMS_PAGES:
        p_html = os.path.join(target_dir, f'{page}.html')
        if os.path.exists(p_html):
            os.remove(p_html)
        p_dir = os.path.join(target_dir, page)
        if os.path.isdir(p_dir):
            shutil.rmtree(p_dir, ignore_errors=True)

    for rel_js in STALE_WMS_JS:
        p_js = os.path.join(target_dir, 'js', rel_js.replace('/', os.sep))
        if os.path.exists(p_js):
            os.remove(p_js)

    for stale_dir in ('.netlify', 'database', 'supabase'):
        p_d = os.path.join(target_dir, stale_dir)
        if os.path.isdir(p_d):
            shutil.rmtree(p_d, ignore_errors=True)

    for stale_file in ('server.js', 'run_engine_helper.cjs', 'Xuat_IGS_Va_Toi_Uu_Phoi.py', 'css/shared.css'):
        p_f = os.path.join(target_dir, stale_file.replace('/', os.sep))
        if os.path.isfile(p_f):
            os.remove(p_f)


def sync_fusion_appdata():
    if not os.path.isdir(appdata_dir):
        print('AppData dir not found; skipping Fusion 360 sync.')
        return
    os.makedirs(fusion_script_dir, exist_ok=True)
    for fn in (
        'Xuat_IGS_Va_Toi_Uu_Phoi.py',
        'Xuat_IGS_Va_Toi_Uu_Phoi.manifest',
        'run_engine_helper.cjs',
        'toi-uu-engine.js',
        'HUONG_DAN_CAI_DAT.txt',
    ):
        src = os.path.join(toiuu_phoi_dir, fn)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(fusion_script_dir, fn))

    print('Copied Fusion 360 script & engine to:', fusion_script_dir)
    for fn in ('Xuat_IGS_Va_Toi_Uu_Phoi.py', 'Xuat_IGS_Va_Toi_Uu_Phoi.manifest', 'run_engine_helper.cjs', 'toi-uu-engine.js'):
        h_repo = sha256_short(os.path.join(toiuu_phoi_dir, fn))
        h_app = sha256_short(os.path.join(fusion_script_dir, fn))
        print(f'  [SHA256] {fn}: repo={h_repo} appData={h_app} match={h_repo == h_app}')


def pack_fusion_portable():
    zip_target = os.path.join(toiuu_phoi_dir, 'Xuat_IGS_Va_Toi_Uu_Phoi_Portable.zip')
    required_files = [
        'Xuat_IGS_Va_Toi_Uu_Phoi.py',
        'Xuat_IGS_Va_Toi_Uu_Phoi.manifest',
        'run_engine_helper.cjs',
        'toi-uu-engine.js',
        'HUONG_DAN_CAI_DAT.txt'
    ]
    missing = [fn for fn in required_files if not os.path.exists(os.path.join(toiuu_phoi_dir, fn))]
    if missing:
        print(f"❌ Thiếu file khi đóng gói Fusion Portable: {missing}")
        sys.exit(1)

    with zipfile.ZipFile(zip_target, 'w', zipfile.ZIP_DEFLATED) as z:
        for fn in required_files:
            z.write(os.path.join(toiuu_phoi_dir, fn), f"Xuat_IGS_Va_Toi_Uu_Phoi/{fn}")

    print(f"✅ ĐÃ ĐÓNG GÓI: {zip_target} ({os.path.getsize(zip_target) / 1024:.1f} KB)")


def build_dist():
    os.makedirs(dist_dir, exist_ok=True)
    clean_stale_wms_from_dir(dist_dir)

    for fn in ROOT_WEB_FILES:
        src = os.path.join(toiuu_phoi_dir, fn)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(dist_dir, fn))

    # Copy css/index.css & css/print-a4.css
    dst_css = os.path.join(dist_dir, 'css')
    os.makedirs(dst_css, exist_ok=True)
    for css_fn in ('index.css', 'print-a4.css'):
        src = os.path.join(toiuu_phoi_dir, 'css', css_fn)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(dst_css, css_fn))

    # Copy js/workshopExport.js & js/index/*
    dst_js = os.path.join(dist_dir, 'js')
    dst_js_idx = os.path.join(dst_js, 'index')
    os.makedirs(dst_js_idx, exist_ok=True)
    shutil.copy2(os.path.join(toiuu_phoi_dir, 'js', 'workshopExport.js'), os.path.join(dst_js, 'workshopExport.js'))

    src_js_idx = os.path.join(toiuu_phoi_dir, 'js', 'index')
    for item in os.listdir(src_js_idx):
        if item.endswith('.js'):
            shutil.copy2(os.path.join(src_js_idx, item), os.path.join(dst_js_idx, item))

    print('Built clean pure-nesting dist/ bundle.')


if __name__ == '__main__':
    if '--pack-fusion' in sys.argv[1:]:
        pack_fusion_portable()
        sys.exit(0)

    if '--fusion-only' in sys.argv[1:]:
        sync_fusion_appdata()
        print('Fusion 360 AppData synchronization completed!')
        sys.exit(0)

    build_dist()
    sync_fusion_appdata()
    print('All synchronization completed!')
