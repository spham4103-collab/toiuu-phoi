"""
End-to-end Playwright verification for xepphoi.cloud pure 1D Nesting rebuild:
  1. Python Xuat_IGS_Va_Toi_Uu_Phoi.py zlib+base64url -> #fusion=... browser decode + auto-optimize
  2. Manual row add & live recalculation
  3. Excel (.xlsx) & Paste import with Merge & Replace flows
  4. Backup JSON (danh_sach_xep_phoi.json) upload
  5. A4 Print preview (#a4PrintSheetRoot) & Excel (.xlsx/.csv) & .IGS bar download
  6. Zero console/page errors & zero WMS/Supabase requests
"""
import importlib.util
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import types
import zipfile

from playwright.sync_api import sync_playwright

ROOT_DIR = r"C:\Users\Administrator\toiuu-phoi"


def load_fusion_encoder():
    # Minimal mock for adsk so module imports cleanly
    adsk_mod = types.ModuleType("adsk")
    adsk_mod.core = types.ModuleType("adsk.core")
    adsk_mod.fusion = types.ModuleType("adsk.fusion")
    sys.modules.setdefault("adsk", adsk_mod)
    sys.modules.setdefault("adsk.core", adsk_mod.core)
    sys.modules.setdefault("adsk.fusion", adsk_mod.fusion)

    spec = importlib.util.spec_from_file_location("fusion_mod", os.path.join(ROOT_DIR, "Xuat_IGS_Va_Toi_Uu_Phoi.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def wait_for_port(host, port, timeout=8.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with socket.create_connection((host, port), timeout=0.5):
                return True
        except OSError:
            time.sleep(0.15)
    raise RuntimeError(f"Server did not start on {host}:{port}")


def make_minimal_xlsx(filepath, rows):
    """Creates a minimal valid .xlsx (OpenXML) using only Python stdlib so no openpyxl dependency is needed."""
    def col_ref(c_idx, r_idx):
        return f"{chr(65 + c_idx)}{r_idx}"

    sheet_rows_xml = []
    for r_i, row in enumerate(rows, start=1):
        cells_xml = []
        for c_i, val in enumerate(row):
            ref = col_ref(c_i, r_i)
            if isinstance(val, (int, float)) and not isinstance(val, bool):
                cells_xml.append(f'<c r="{ref}" t="n"><v>{val}</v></c>')
            else:
                esc = str(val).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                cells_xml.append(f'<c r="{ref}" t="inlineStr"><is><t>{esc}</t></is></c>')
        sheet_rows_xml.append(f'<row r="{r_i}">{"".join(cells_xml)}</row>')

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(sheet_rows_xml)}</sheetData>'
        '</worksheet>'
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '</Types>'
    )
    rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )
    wb_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="BOM" sheetId="1" r:id="rId1"/></sheets>'
        '</workbook>'
    )
    wb_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '</Relationships>'
    )
    with zipfile.ZipFile(filepath, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", rels)
        z.writestr("xl/workbook.xml", wb_xml)
        z.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        z.writestr("xl/worksheets/sheet1.xml", sheet_xml)


def run_e2e():
    mod = load_fusion_encoder()
    port = 3199
    base_url = f"http://127.0.0.1:{port}"

    env = dict(os.environ)
    env["PORT"] = str(port)
    env["HOST"] = "127.0.0.1"
    proc = subprocess.Popen(
        ["node", "server.js"],
        cwd=ROOT_DIR,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    tmp_dir = tempfile.mkdtemp(prefix="xepphoi_e2e_")
    try:
        wait_for_port("127.0.0.1", port)

        # Build realistic Fusion payload from Xuat_IGS_Va_Toi_Uu_Phoi.py
        fusion_parts = [
            {"name": "Chân bàn Hộp 40x40x1.8 L750", "profile": "Hộp 40x40x1.8", "length": 750.0, "qty": 4, "style": "thang", "mat": 0},
            {"name": "Giằng dọc Hộp 30x30x1.8 L1420 Ke2", "profile": "Hộp 30x30x1.8", "length": 1420.0, "qty": 4, "style": "ke", "mat": 30},
            {"name": "Giằng ngang Hộp 30x30x1.8 L640 Ke1", "profile": "Hộp 30x30x1.8", "length": 640.0, "qty": 6, "style": "ke1", "mat": 30},
        ]
        hash_payload, backup_payload = mod.build_fusion_share_payload(
            "Ban_Thao_Tac_F360_Demo", fusion_parts, stock_len=6000, clamp_len=120, kerf=2, source_document="BanThaoTac.f3d"
        )
        fusion_url = mod.encode_fusion_hash_url(hash_payload, base_url=base_url)

        xlsx_path = os.path.join(tmp_dir, "test_bom.xlsx")
        make_minimal_xlsx(xlsx_path, [
            ["Quy cách", "Tên chi tiết", "Chiều dài (mm)", "Số lượng", "Đầu cắt", "Mặt vát (mm)"],
            ["Hộp 50x50x2.0", "Thanh giằng vát 30°", 980, 4, "Vát 30°", 50],
            ["Ống Ø48x2.0", "Ống hàm ếch", 1250, 3, "Hàm ếch", 48],
        ])

        json_path = os.path.join(tmp_dir, "danh_sach_xep_phoi.json")
        with open(json_path, "w", encoding="utf-8") as fj:
            json.dump(backup_payload, fj, ensure_ascii=False, indent=2)

        console_errors = []
        page_errors = []
        supabase_requests = []

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(accept_downloads=True)
            page = context.new_page()

            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on("request", lambda req: supabase_requests.append(req.url) if "supabase" in req.url.lower() else None)

            # 1. Test #fusion= open directly (no login gate!)
            page.goto(fusion_url, wait_until="networkidle")
            page.wait_for_selector(".parts-row", timeout=8000)

            title = page.title()
            assert "Xếp Phôi Laser Ống 3D" in title, f"Unexpected title: {title}"
            assert page.locator("#loginOverlayGate").count() == 0, "Login overlay must be completely removed"
            assert page.locator(".subnav-bar").count() == 0, "WMS subnav-bar must be completely removed"

            drawing_name = page.locator("#inpDrawingName").input_value()
            assert drawing_name == "Ban_Thao_Tac_F360_Demo", f"Expected projectName from #fusion=, got {drawing_name!r}"
            assert page.locator(".parts-row").count() == 3, f"Expected 3 Fusion part rows, got {page.locator('.parts-row').count()}"
            assert page.locator(".pattern-card").count() >= 2, "Expected rendered SVG cutting pattern cards"
            assert "#fusion=" not in page.url, "Hash should be cleaned from URL after decoding"
            toast_txt = page.locator("#toast").inner_text()
            assert "Đã nhận 3 dòng phôi từ Fusion 360" in toast_txt, f"Unexpected toast: {toast_txt}"
            print("[OK] E2E 1: Fusion 360 #fusion= hash decoded cleanly, auto-optimized & cleaned URL")

            # 2. Manual row add & Level-3 CAD/CAM simulator UI interactions
            page.click("#btnAddPart")
            rows = page.locator(".parts-row")
            assert rows.count() == 4
            last_row = rows.nth(3)
            last_row.locator('[data-f="name"]').fill("Thanh thêm tay")
            last_row.locator('[data-f="length"]').fill("520")
            last_row.locator('[data-f="qty"]').fill("2")
            last_row.locator('[data-end="L"]').select_option("miter")
            page.wait_for_timeout(120)
            rows.nth(3).locator('[data-ang="L"]').fill("30")
            page.click("#btnCalculate")
            page.wait_for_timeout(250)
            kpi_card0_label = page.locator("#kpiContainer .kpi-card").nth(0).locator(".kpi-label").inner_text()
            assert "16 chi tiết" in kpi_card0_label, f"Expected '16 chi tiết' in Card 0 label, got {kpi_card0_label}"
            kpi_saving = page.locator("#kpiContainer .kpi-card").nth(3).locator(".kpi-val").inner_text()
            assert "+" in kpi_saving and "mm" in kpi_saving, f"Expected 3D interlock savings KPI, got {kpi_saving}"

            # 2B. Test View Modes (front -> top -> both), Zoom slider, Close-Up Inspector & Collapsible Input Panel
            for mode in ["front", "top", "both"]:
                page.click(f'#cadViewModeSwitch button[data-view="{mode}"]')
                page.wait_for_timeout(120)
                svg_html = page.locator("#patternsContainer").inner_html()
                assert "NaN" not in svg_html and "undefined" not in svg_html, f"Invalid SVG numbers in view mode {mode}"
                assert page.locator(".svg-piece-group").count() >= 1, f"Missing piece groups in view mode {mode}"

            page.locator("#rngCadZoom").evaluate("el => { el.value = '250'; el.dispatchEvent(new Event('input', { bubbles: true })); }")
            page.wait_for_timeout(100)
            assert page.locator("#lblCadZoom").inner_text().strip() == "250%"
            inner_style = page.locator(".bar-svg-inner").first.get_attribute("style") or ""
            assert "250%" in inner_style, f"Expected SVG inner zoom 250%, got {inner_style}"

            page.locator(".svg-piece-group").first.click()
            page.wait_for_selector("#closeupInspectorPanel", state="visible", timeout=3000)
            insp_txt = page.locator("#inspectorMetaGrid").inner_text()
            assert "Góc xoay lắp máy" in insp_txt and "Tọa độ trên cây 6m" in insp_txt, f"Unexpected inspector text: {insp_txt}"
            page.click("#btnCloseInspector")

            page.click("#btnToggleWorkbenchPanel")
            assert page.locator("#workbenchInputGrid.is-collapsed").count() == 1, "Workbench input grid should collapse"
            page.click("#btnToggleWorkbenchPanel")
            assert page.locator("#workbenchInputGrid.is-collapsed").count() == 0, "Workbench input grid should expand"
            print("[OK] E2E 2: Manual entry, 3D angle edit, view modes (0°/90°/both), 250% zoom, close-up inspector & collapsible panel verified")

            # 3A. Excel upload -> Merge mode
            page.click("#btnOpenExcel")
            page.set_input_files("#inpExcelFile", xlsx_path)
            page.wait_for_selector("#excelPreviewWrap", state="visible", timeout=5000)
            assert page.locator("#excelPreviewBody tr").count() == 2, "Excel preview should show 2 parsed rows"
            assert page.locator("#btnApplyExcelMerge").is_visible(), "Merge button must show when list already has items"
            page.click("#btnApplyExcelMerge")
            page.wait_for_timeout(250)
            assert page.locator(".parts-row").count() == 6, f"Expected 6 rows after Merge, got {page.locator('.parts-row').count()}"
            print("[OK] E2E 3A: Excel (.xlsx) import Merge verified (4 + 2 = 6 rows, including Vát 30° & Hàm ếch)")

            # 3B. Excel upload -> Replace mode
            page.click("#btnOpenExcel")
            page.set_input_files("#inpExcelFile", xlsx_path)
            page.wait_for_selector("#excelPreviewWrap", state="visible", timeout=5000)
            page.click("#btnApplyExcelReplace")
            page.wait_for_timeout(250)
            assert page.locator(".parts-row").count() == 2, f"Expected 2 rows after Replace, got {page.locator('.parts-row').count()}"
            print("[OK] E2E 3B: Excel (.xlsx) import Replace verified (2 rows)")

            # 4. Paste from Excel -> Merge
            page.click("#btnQuickPaste")
            page.fill("#txtPaste", "Thanh dán\t750\t4\tke1\t25")
            page.locator('input[name="pasteImportMode"][value="merge"]').check()
            page.click("#btnApplyPaste")
            page.wait_for_timeout(250)
            assert page.locator(".parts-row").count() == 3, f"Expected 3 rows after Paste Merge, got {page.locator('.parts-row').count()}"
            print("[OK] E2E 4: Copy-paste from Excel Merge verified")

            # 5. Backup danh_sach_xep_phoi.json upload -> Replace
            page.click("#btnDropdownImportToggle")
            page.click("#btnLoadFusion")
            page.locator('input[name="fusionImportMode"][value="replace"]').check()
            page.set_input_files("#inpFusionFile", json_path)
            page.wait_for_timeout(250)
            assert page.locator(".parts-row").count() == 3, "Backup JSON should restore 3 Fusion parts"
            print("[OK] E2E 5: Backup danh_sach_xep_phoi.json import verified")

            # 6. A4 Print HTML generation
            page.evaluate("window._printed = false; window.print = () => { window._printed = true; };")
            page.click("#btnPrintPDF")
            printed = page.evaluate("window._printed")
            a4_html = page.locator("#a4PrintSheetRoot").inner_html()
            assert printed is True, "window.print() should have been invoked"
            assert "Ban_Thao_Tac_F360_Demo" in a4_html and "TỔNG HỢP CÂY PHÔI" in a4_html.upper()
            assert "THỨ TỰ CẮT" in a4_html.upper() and "a4-cut-seq-table" in a4_html and "NaN" not in a4_html
            print("[OK] E2E 6: Vector A4 Print sheet & cut sequence table verified")

            # 7. Excel export download + IGS bar export download
            with page.expect_download() as dl_info:
                page.click("#btnExportCSV")
            dl = dl_info.value
            assert dl.suggested_filename.endswith(".xlsx") or dl.suggested_filename.endswith(".csv"), f"Unexpected export filename: {dl.suggested_filename}"
            print(f"[OK] E2E 7A: Result Excel/CSV download verified ({dl.suggested_filename})")

            with page.expect_download() as igs_dl_info:
                page.locator(".btn-export-bar").first.click()
            igs_dl = igs_dl_info.value
            assert igs_dl.suggested_filename.endswith(".igs"), f"Unexpected IGS filename: {igs_dl.suggested_filename}"
            print(f"[OK] E2E 7B: Client-side .IGS bar download verified ({igs_dl.suggested_filename})")

            assert len(supabase_requests) == 0, f"Unexpected Supabase requests: {supabase_requests}"
            assert len(page_errors) == 0, f"Page JS errors: {page_errors}"
            assert len(console_errors) == 0, f"Console errors: {console_errors}"

            # 8. Smart Quick-Add + Row Profile Combobox + Multi-tab sessionStorage isolation
            page.fill("#inpSmartQuickAdd", "Ống D34x1.4 L800 SL 12")
            page.wait_for_selector("#smartQuickPreview", state="visible", timeout=3000)
            prev_txt = page.locator("#smartQuickPreview").inner_text()
            assert ("Ống Ø34×1.4" in prev_txt or "Ống Ø34x1.4" in prev_txt) and "800 mm" in prev_txt, f"Unexpected preview: {prev_txt}"
            page.locator("#inpSmartQuickAdd").press("Enter")
            page.wait_for_timeout(200)
            assert page.locator(".parts-row").count() >= 1, "Smart Quick-Add should insert row"

            # Verify draft is stored in sessionStorage (not localStorage) & reloads on F5
            has_session_draft = page.evaluate("Boolean(sessionStorage.getItem('xepphoi_tab_draft_v1'))")
            has_local_draft = page.evaluate("Boolean(localStorage.getItem('xepphoi_tab_draft_v1'))")
            assert has_session_draft is True and has_local_draft is False, "Draft must be in sessionStorage only"
            page.reload(wait_until="networkidle")
            page.wait_for_selector(".parts-row", timeout=5000)
            assert page.locator("#inpDrawingName").input_value() == "Ban_Thao_Tac_F360_Demo"

            # Open Tab 2 in same browser context -> must start clean (0 parts), independent of Tab 1!
            page2 = context.new_page()
            page2.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page2.on("pageerror", lambda err: page_errors.append(str(err)))
            page2.goto(base_url, wait_until="networkidle")
            page2.wait_for_timeout(300)
            assert page2.locator(".parts-row").count() == 0, "New clean tab must not pull parts from Tab 1"
            page2.close()
            print("[OK] E2E 8: Smart Quick-Add preview/Enter + sessionStorage F5 reload + multi-tab isolation verified")

            assert len(page_errors) == 0, f"Page JS errors: {page_errors}"
            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except Exception:
            proc.kill()
        import shutil
        shutil.rmtree(tmp_dir, ignore_errors=True)

    print("\nALL E2E BROWSER CHECKS PASSED WITH ZERO ERRORS!")


if __name__ == "__main__":
    run_e2e()
