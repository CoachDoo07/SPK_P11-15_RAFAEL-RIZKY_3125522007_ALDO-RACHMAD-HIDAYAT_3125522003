import os
import sys
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.text import PP_ALIGN
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE

# 1. Inisialisasi Presentasi Widescreen 16:9
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

# Palet Warna Profesional (Tema Kelapa Sawit & Ekologi)
PALM_DARK = RGBColor(20, 83, 45)      # Deep Forest Green (#14532d)
PALM_PRIMARY = RGBColor(22, 163, 74)   # Emerald (#16a34a)
PALM_LIGHT = RGBColor(240, 253, 244)   # Light Mint (#f0fdf4)
SLATE_DARK = RGBColor(30, 41, 59)      # Charcoal Text (#1e293b)
SLATE_MUTED = RGBColor(100, 116, 139)  # Subdued Text (#64748b)
WHITE = RGBColor(255, 255, 255)
AMBER_ACCENT = RGBColor(217, 119, 6)   # Gold/Amber (#d97706)
CARD_BG = RGBColor(255, 255, 255)
CARD_BORDER = RGBColor(226, 232, 240)
BG_LIGHT = RGBColor(248, 250, 252)

SS_DIR = os.path.join(os.path.dirname(__file__), '..', 'screenshots')

blank_layout = prs.slide_layouts[6]

def add_header(slide, title_text, category_text="SPK PEMILIHAN PUPUK BIBIT KELAPA SAWIT (METODE SAW)"):
    # Header bar
    header_box = slide.shapes.add_textbox(Inches(0.8), Inches(0.4), Inches(11.7), Inches(1.1))
    tf = header_box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    
    p_cat = tf.paragraphs[0]
    p_cat.text = category_text.upper()
    p_cat.font.size = Pt(10)
    p_cat.font.bold = True
    p_cat.font.color.rgb = PALM_PRIMARY
    
    p_title = tf.add_paragraph()
    p_title.text = title_text
    p_title.font.size = Pt(22)
    p_title.font.bold = True
    p_title.font.color.rgb = PALM_DARK
    p_title.space_before = Pt(3)

def add_card(slide, left, top, width, height, bg_color=CARD_BG, border_color=CARD_BORDER):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = bg_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(1.5)
    else:
        shape.line.fill.background()
    return shape

# ==============================================================================
# SLIDE 1: TITLE SLIDE
# ==============================================================================
slide1 = prs.slides.add_slide(blank_layout)

# Background
bg1 = slide1.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(13.333), Inches(7.5))
bg1.fill.solid()
bg1.fill.fore_color.rgb = PALM_DARK
bg1.line.fill.background()

# Title text frame
title_box = slide1.shapes.add_textbox(Inches(1.0), Inches(1.2), Inches(11.3), Inches(3.2))
tf1 = title_box.text_frame
tf1.word_wrap = True

p_badge = tf1.paragraphs[0]
p_badge.text = "TUGAS BESAR SISTEM PENDUKUNG KEPUTUSAN (SPK) • 2026"
p_badge.font.size = Pt(12)
p_badge.font.bold = True
p_badge.font.color.rgb = RGBColor(167, 243, 208)

p_main = tf1.add_paragraph()
p_main.text = "Sistem Pendukung Keputusan Pemilihan Jenis Pupuk Bibit Kelapa Sawit"
p_main.font.size = Pt(32)
p_main.font.bold = True
p_main.font.color.rgb = WHITE
p_main.space_before = Pt(10)

p_sub = tf1.add_paragraph()
p_sub.text = "Implementasi Metode Simple Additive Weighting (SAW) Berbasis Aturan Agronomi Berlapis (Multi-Tier Decision Framework)"
p_sub.font.size = Pt(16)
p_sub.font.color.rgb = RGBColor(220, 252, 231)
p_sub.space_before = Pt(10)

# Team Card
card_team = add_card(slide1, Inches(1.0), Inches(4.7), Inches(11.333), Inches(1.9), bg_color=RGBColor(26, 96, 54), border_color=RGBColor(34, 197, 94))
tb_team = slide1.shapes.add_textbox(Inches(1.3), Inches(4.9), Inches(10.7), Inches(1.5))
tf_team = tb_team.text_frame
tf_team.word_wrap = True

p_th = tf_team.paragraphs[0]
p_th.text = "TIM PENGEMBANG MAHASISWA:"
p_th.font.size = Pt(11)
p_th.font.bold = True
p_th.font.color.rgb = RGBColor(187, 247, 208)

p_m1 = tf_team.add_paragraph()
p_m1.text = "1. Rafael Rizky Luga Tanjung (NRP: 3125522007) — Pengembang Sistem & Implementasi Algoritma SAW"
p_m1.font.size = Pt(13)
p_m1.font.bold = True
p_m1.font.color.rgb = WHITE
p_m1.space_before = Pt(4)

p_m2 = tf_team.add_paragraph()
p_m2.text = "2. Aldo Rachmat Hidayat      (NRP: 3125522003) — Analis Agronomi, Basis Data & UI/UX"
p_m2.font.size = Pt(13)
p_m2.font.bold = True
p_m2.font.color.rgb = WHITE
p_m2.space_before = Pt(4)


# ==============================================================================
# SLIDE 2: LATAR BELAKANG & MASALAH AGRI-NURSERY
# ==============================================================================
slide2 = prs.slides.add_slide(blank_layout)
add_header(slide2, "Latar Belakang & Urgensi Pemupukan Cerdas di Pembibitan Sawit")

# 3 Kolom Masalah
cols_data = [
    ("1. Pemupukan Kalender Seragam",
     "Seringkali pemupukan di pembibitan (nursery) dilakukan tanpa memeriksa kondisi visual bibit dan kadar lengas tanah secara riil, memicu pemborosan operasional.",
     RGBColor(254, 242, 242), RGBColor(239, 68, 68)),
    ("2. Risiko Leaching & Plasmolisis",
     "Pupuk yang diaplikasikan saat tanah jenuh air akan langsung tercuci (leaching) dan memicu busuk akar. Sebaliknya, saat tanah kering memicu stres garam/plasmolisis.",
     RGBColor(254, 243, 199), RGBColor(245, 158, 11)),
    ("3. Solusi SPK Multi-Tier",
     "Sistem menghadirkan aturan kelayakan waktu (Timing Check), perangkingan SAW transparan, panduan tie-breaking setara, dan penyesuaian dosis berdasarkan pH media.",
     RGBColor(240, 253, 244), RGBColor(22, 163, 74))
]

col_w = Inches(3.64)
col_gap = Inches(0.4)
left_base = Inches(0.8)

for i, (title, desc, bg, border) in enumerate(cols_data):
    c_left = left_base + i * (col_w + col_gap)
    add_card(slide2, c_left, Inches(1.8), col_w, Inches(4.8), bg_color=bg, border_color=border)
    
    tb = slide2.shapes.add_textbox(c_left + Inches(0.3), Inches(2.1), col_w - Inches(0.6), Inches(4.2))
    tf = tb.text_frame
    tf.word_wrap = True
    
    p1 = tf.paragraphs[0]
    p1.text = title
    p1.font.size = Pt(16)
    p1.font.bold = True
    p1.font.color.rgb = SLATE_DARK
    
    p2 = tf.add_paragraph()
    p2.text = desc
    p2.font.size = Pt(13)
    p2.font.color.rgb = SLATE_DARK
    p2.space_before = Pt(14)
    p2.line_spacing = 1.3


# ==============================================================================
# SLIDE 3: ARSITEKTUR KEPUTUSAN 4-LAYER
# ==============================================================================
slide3 = prs.slides.add_slide(blank_layout)
add_header(slide3, "Kerangka Arsitektur Keputusan Berlapis (4-Layer Framework)")

layers = [
    ("Layer 1: Aturan Kelayakan Waktu (Timing Suitability Rule)",
     "Mengevaluasi kelembapan tanah polybag. Jika 'terlalu_basah' -> TUNDA (Algoritma SAW dipotong demi mencegah leaching). Jika 'rendah' -> SIRAM DAHULU. Jika 'optimal' -> LAYAK.",
     PALM_DARK),
    ("Layer 2: Algoritma Simple Additive Weighting (SAW)",
     "Mengevaluasi 5 alternatif pupuk (Urea, NPK, SP-36, KCl, POC) berdasarkan 4 kriteria agronomi (Kondisi Daun C1, Fase C2, pH C3, Lengas C4) dengan normalisasi benefit & cost.",
     PALM_PRIMARY),
    ("Layer 3: Pengecekan Pilihan Setara (Tie-Breaking Rule)",
     "Jika |Skor Peringkat 1 - Skor Peringkat 2| < EQUIVALENCE_THRESHOLD (default 0.05), sistem menetapkan keduanya setara dan menerbitkan dosis lengkap untuk kedua pupuk.",
     AMBER_ACCENT),
    ("Layer 4: Penentuan Dosis Spesifik Fase & Koreksi pH Media",
     "Memberikan takaran gram/bibit terukur, interval aplikasi, metode penempatan, koreksi dosis Urea pada pH masam, serta instruksi kapur dolomit per fase.",
     RGBColor(99, 102, 241))
]

l_top = Inches(1.7)
l_h = Inches(1.2)
l_gap = Inches(0.18)

for i, (title, desc, color) in enumerate(layers):
    cur_top = l_top + i * (l_h + l_gap)
    add_card(slide3, Inches(0.8), cur_top, Inches(11.733), l_h, bg_color=WHITE, border_color=color)
    
    # Left accent strip
    strip = slide3.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.8), cur_top, Inches(0.2), l_h)
    strip.fill.solid()
    strip.fill.fore_color.rgb = color
    strip.line.fill.background()
    
    tb = slide3.shapes.add_textbox(Inches(1.2), cur_top + Inches(0.12), Inches(11.1), l_h - Inches(0.24))
    tf = tb.text_frame
    tf.word_wrap = True
    
    p1 = tf.paragraphs[0]
    p1.text = title
    p1.font.size = Pt(14)
    p1.font.bold = True
    p1.font.color.rgb = color
    
    p2 = tf.add_paragraph()
    p2.text = desc
    p2.font.size = Pt(11.5)
    p2.font.color.rgb = SLATE_DARK
    p2.space_before = Pt(3)


# ==============================================================================
# SLIDE 4: DASHBOARD & MONITORING NURSERY
# ==============================================================================
slide4 = prs.slides.add_slide(blank_layout)
add_header(slide4, "Langkah 1: Dashboard Eksekutif & Monitoring Nursery")

# Image on left
img_path = os.path.join(SS_DIR, '01_dashboard.png')
if os.path.exists(img_path):
    slide4.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.6))

# Explanation on right
add_card(slide4, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=CARD_BORDER)
tb_d = slide4.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_d = tb_d.text_frame
tf_d.word_wrap = True

p = tf_d.paragraphs[0]
p.text = "Fitur Utama Dashboard:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = PALM_DARK

points_d = [
    "KPI Real-Time: Total rekomendasi yang tersimpan dan pupuk yang paling dominan direkomendasikan.",
    "Status Rasio Kelayakan Waktu: Grafik donat interaktif (Chart.js) memetakan proporsi LAYAK, SIRAM DAHULU, dan TUNDA.",
    "Distribusi Varietas & Fase: Visualisasi sebaran bibit yang diuji (DxP Marihat, Yangambi, Topaz, dll).",
    "Tabel Aktivitas Terakhir: Rekapitulasi rekomendasi terbaru dengan akses 1-klik ke transparansi SAW."
]

for pt in points_d:
    p = tf_d.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(8)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 5: FORMULIR INPUT & PRESET SIMULASI
# ==============================================================================
slide5 = prs.slides.add_slide(blank_layout)
add_header(slide5, "Langkah 2: Formulir Analisis & Preset Skenario Cepat")

img_path = os.path.join(SS_DIR, '00_form_input.png')
if os.path.exists(img_path):
    slide5.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.6))

add_card(slide5, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=CARD_BORDER)
tb_f = slide5.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_f = tb_f.text_frame
tf_f.word_wrap = True

p = tf_f.paragraphs[0]
p.text = "Parameter Analisis Bibit:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = PALM_DARK

points_f = [
    "C1 - Kondisi Daun: Menguning merata (Def. N), Nekrosis tepi (Def. K), Pucat kerdil (Def. P), Normal.",
    "C2 - Fase Bibit: Pre-Nursery (1-3 bln), Main Nursery Awal (4-7 bln), Main Nursery Lanjut (8-12 bln).",
    "C3 - pH Media: Asam (< 5.0), Optimal (5.5 - 6.5), Basa (> 6.5).",
    "C4 - Kelembapan Media: Rendah (kering), Optimal (kapasitas lapang), Terlalu basah (jenuh air).",
    "6 Preset Simulasi Sekali Klik: Memfasilitasi demo sidang pengujian berbagai kondisi ekstrem secara instan."
]

for pt in points_f:
    p = tf_f.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(8)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 6: HASIL SAW - PILIHAN SETARA & DOSIS GANDA
# ==============================================================================
slide6 = prs.slides.add_slide(blank_layout)
add_header(slide6, "Langkah 3: Hasil Rekomendasi Pilihan Setara (Tie-Breaking Rule)")

img_path = os.path.join(SS_DIR, '04_hasil_pilihan_setara_saw.png')
if os.path.exists(img_path):
    slide6.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.2))

add_card(slide6, Inches(8.3), Inches(1.8), Inches(4.233), Inches(5.1), bg_color=WHITE, border_color=AMBER_ACCENT)
tb_res = slide6.shapes.add_textbox(Inches(8.55), Inches(2.0), Inches(3.733), Inches(4.7))
tf_res = tb_res.text_frame
tf_res.word_wrap = True

p = tf_res.paragraphs[0]
p.text = "Fitur Cerdas Pilihan Setara:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = AMBER_ACCENT

points_res = [
    "Skenario Uji: Daun menguning merata pada fase main nursery awal.",
    "Perhitungan Skor SAW: Peringkat 1 Urea (V = 0.9500), Peringkat 2 NPK (V = 0.9300).",
    "Selisih Nilai Delta = 0.0200 (< 0.05): Memicu tie-breaking rule secara otomatis.",
    "Panduan Dosis Ganda: Sistem menyajikan takaran dan cara penempatan lengkap untuk KEDUA pupuk sekaligus.",
    "Manfaat Operasional: Petugas nursery dapat langsung menggunakan NPK jika stok Urea kosong tanpa perlu analisis ulang."
]

for pt in points_res:
    p = tf_res.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(7)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 7: TRANSPARANSI ALGORITMA SAW
# ==============================================================================
slide7 = prs.slides.add_slide(blank_layout)
add_header(slide7, "Transparansi Algoritma & Matriks Perhitungan SAW")

# 3 Tahapan Rumus Matematika
stages = [
    ("Tahap 1: Matriks Keputusan (X)",
     "Memetakan rating kecocokan 5 alternatif pupuk terhadap 4 kriteria berdasarkan kondisi spesifik input pengguna (skala 1 - 5).",
     "X = [x_ij]_(5 x 4)"),
    ("Tahap 2: Normalisasi Matriks (R)",
     "Kriteria Benefit: r_ij = x_ij / max(x_j)\nKriteria Cost: r_ij = min(x_j) / x_ij\n(Dihitung presisi tanpa pembulatan dini agar bebas akumulasi error).",
     "R = [r_ij]_(5 x 4)"),
    ("Tahap 3: Perangkingan Preferensi (V)",
     "Perkalian matriks ternormalisasi dengan vektor bobot kriteria w_j:\nV_i = sum(w_j * r_ij)\nSkor akhir dibulatkan 4 desimal untuk perankingan.",
     "V_i in [0.00, 1.00]")
]

for i, (st_title, st_desc, st_formula) in enumerate(stages):
    c_left = Inches(0.8) + i * Inches(4.0)
    add_card(slide7, c_left, Inches(1.8), Inches(3.7), Inches(5.1), bg_color=WHITE, border_color=PALM_PRIMARY)
    
    tb_s = slide7.shapes.add_textbox(c_left + Inches(0.25), Inches(2.0), Inches(3.2), Inches(4.7))
    tf_s = tb_s.text_frame
    tf_s.word_wrap = True
    
    p = tf_s.paragraphs[0]
    p.text = st_title
    p.font.size = Pt(15)
    p.font.bold = True
    p.font.color.rgb = PALM_DARK
    
    p_f = tf_s.add_paragraph()
    p_f.text = st_formula
    p_f.font.size = Pt(12)
    p_f.font.bold = True
    p_f.font.color.rgb = PALM_PRIMARY
    p_f.space_before = Pt(6)
    
    p_d = tf_s.add_paragraph()
    p_d.text = st_desc
    p_d.font.size = Pt(11)
    p_d.font.color.rgb = SLATE_DARK
    p_d.space_before = Pt(10)
    p_d.line_spacing = 1.3


# ==============================================================================
# SLIDE 8: TIMING RULE - STATUS TUNDA
# ==============================================================================
slide8 = prs.slides.add_slide(blank_layout)
add_header(slide8, "Langkah 4: Aturan Kelayakan Waktu — Status TUNDA Pemupukan")

img_path = os.path.join(SS_DIR, '05_hasil_tunda.png')
if os.path.exists(img_path):
    slide8.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.6))

add_card(slide8, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=RGBColor(239, 68, 68))
tb_t = slide8.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_t = tb_t.text_frame
tf_t.word_wrap = True

p = tf_t.paragraphs[0]
p.text = "Aturan Proteksi TUNDA:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = RGBColor(185, 28, 28)

points_t = [
    "Pemicu: Kelembapan media tanam 'terlalu_basah' (jenuh air / menggenang).",
    "Prinsip Agronomi: Tanah jenuh air memicu pencucian hara (leaching) ke luar polybag, denitrifikasi gas, dan pembusukan perakaran bibit.",
    "Pemutusan Eksekusi SAW: Sistem secara sadar TIDAK menjalankan algoritma SAW demi mencegah rekomendasi semu yang berisiko merugikan kebun.",
    "Panduan Lapangan: Petugas diinstruksikan menunda 1-2 hari hingga aerasi dan kapasitas lapang tercapai."
]

for pt in points_t:
    p = tf_t.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(8)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 9: TIMING RULE - STATUS SIRAM DAHULU
# ==============================================================================
slide9 = prs.slides.add_slide(blank_layout)
add_header(slide9, "Langkah 5: Aturan Kelayakan Waktu — Status SIRAM DAHULU")

img_path = os.path.join(SS_DIR, '06_hasil_siram_dahulu.png')
if os.path.exists(img_path):
    slide9.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.6))

add_card(slide9, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=AMBER_ACCENT)
tb_s = slide9.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_s = tb_s.text_frame
tf_s.word_wrap = True

p = tf_s.paragraphs[0]
p.text = "Aturan SIRAM DAHULU:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = AMBER_ACCENT

points_s = [
    "Pemicu: Kelembapan media tanam berstatus 'rendah' (media kering di bawah kapasitas lapang).",
    "Bahaya Plasmolisis: Memberikan pupuk kimia langsung pada tanah kering akan menarik cairan sel akar ke luar (plasmolisis) dan membakar perakaran muda.",
    "Alur Keputusan: SAW tetap dijalankan untuk memilih pupuk terbaik, namun dengan prasyarat operasional ketat.",
    "Instruksi Teknis: Lakukan penyiraman air bersih hingga lembap merata, tunggu 30-60 menit hingga air meresap, baru taburkan pupuk rekomendasi."
]

for pt in points_s:
    p = tf_s.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(8)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 10: PENGARUH pH MEDIA & KOREKSI DOSIS
# ==============================================================================
slide10 = prs.slides.add_slide(blank_layout)
add_header(slide10, "Langkah 6: Pengaruh pH Media & Koreksi Dosis Selektif")

img_path = os.path.join(SS_DIR, '07_hasil_ph_asam.png')
if os.path.exists(img_path):
    slide10.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.6))

add_card(slide10, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=PALM_PRIMARY)
tb_ph = slide10.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_ph = tb_ph.text_frame
tf_ph.word_wrap = True

p = tf_ph.paragraphs[0]
p.text = "Koreksi Agronomi pH Media:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = PALM_DARK

points_ph = [
    "Koreksi Selektif Urea (A1): Hanya Urea yang diturunkan dosisnya ke batas bawah pada pH asam (< 5.0) karena sifat hidrolisisnya yang mengasamkan tanah.",
    "NPK & POC Tidak Diturunkan: Dosis NPK dan POC dipertahankan pada takaran standar tanpa penurunan massal yang tidak berdasar.",
    "Aplikasi Kapur Dolomit: Disertai anjuran pemberian dolomit terpisah per fase (5-10 g/polybag besar di main nursery; konsultasi petugas pada pre-nursery) dengan jeda 2 minggu.",
    "Transparansi Flag Verified: Menampilkan label 'Belum Tervalidasi' jika dosis telah disesuaikan dari acuan dasar."
]

for pt in points_ph:
    p = tf_ph.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(7)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 11: ARSIP RIWAYAT & EKSPOR CSV AMAN
# ==============================================================================
slide11 = prs.slides.add_slide(blank_layout)
add_header(slide11, "Langkah 7: Pengelolaan Arsip Riwayat & Ekspor CSV Aman")

img_path = os.path.join(SS_DIR, '02_halaman_riwayat.png')
if os.path.exists(img_path):
    slide11.shapes.add_picture(img_path, Inches(0.8), Inches(1.8), width=Inches(7.6))

add_card(slide11, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=CARD_BORDER)
tb_h = slide11.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_h = tb_h.text_frame
tf_h.word_wrap = True

p = tf_h.paragraphs[0]
p.text = "Fitur Halaman Riwayat:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = PALM_DARK

points_h = [
    "Pencarian & Filter Multikriteria: Pencarian batch, varietas, pupuk dengan proteksi wildcard SQL (LIKE ESCAPE '\\').",
    "Filter Status & Fase: Memfilter riwayat berdasarkan status kelayakan waktu dan fase pembibitan.",
    "Ekspor CSV Aman (Mitigasi Formula Injection): Menetralkan sel yang diawali karakter formula (=, +, -, @, \\t, \\r) dengan prefix tanda kutip tunggal (').",
    "Proteksi Otorisasi Admin: Fitur 'Hapus Riwayat' dan 'Kosongkan Riwayat' dilindungi middleware requireAdmin."
]

for pt in points_h:
    p = tf_h.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(11)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(8)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 12: PENGATURAN BOBOT, MATRIKS & KEAMANAN
# ==============================================================================
slide12 = prs.slides.add_slide(blank_layout)
add_header(slide12, "Langkah 8: Pengaturan Administrator & Arsitektur Keamanan")

img_p = os.path.join(SS_DIR, '03_halaman_pengaturan.png')
if os.path.exists(img_p):
    slide12.shapes.add_picture(img_p, Inches(0.8), Inches(1.8), width=Inches(7.6))

add_card(slide12, Inches(8.7), Inches(1.8), Inches(3.833), Inches(5.1), bg_color=WHITE, border_color=PALM_DARK)
tb_s = slide12.shapes.add_textbox(Inches(8.95), Inches(2.0), Inches(3.333), Inches(4.7))
tf_s = tb_s.text_frame
tf_s.word_wrap = True

p = tf_s.paragraphs[0]
p.text = "Fitur Admin & Keamanan:"
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = PALM_DARK

points_sec = [
    "Editor Bobot Dinamis: Validasi ketat total bobot = 1.00 (+-0.001) dan penolakan bobot negatif.",
    "Editor Matriks Kecocokan: Validasi skor integer murni (1-5) dan pembatasan alasan maksimal 300 karakter.",
    "Rate Limiting In-Memory: Maks 5 percobaan gagal per IP+User/15 menit (HTTP 429) & proteksi DDoS rekomendasi.",
    "Proteksi CSRF & Sesi: Verifikasi timingSafeEqual, regenerasi sesi saat login, dan lazy CSRF token.",
    "Keamanan HTTP Header: X-Content-Type-Options: nosniff, X-Frame-Options: DENY, Referrer-Policy, dan CSP."
]

for pt in points_sec:
    p = tf_s.add_paragraph()
    p.text = "• " + pt
    p.font.size = Pt(10.5)
    p.font.color.rgb = SLATE_DARK
    p.space_before = Pt(7)
    p.line_spacing = 1.2


# ==============================================================================
# SLIDE 13: KESIMPULAN & NILAI TAMBAH
# ==============================================================================
slide13 = prs.slides.add_slide(blank_layout)
add_header(slide13, "Kesimpulan, Nilai Tambah & Integritas Akademik")

# 4 Kartu Kesimpulan
recap_cards = [
    ("Transparansi SAW Lengkap",
     "Algoritma SAW diimplementasikan secara terbuka hingga ke visualisasi matriks R dan V, menjamin keputusan yang dapat dipertanggungjawabkan kepada auditor perkebunan.",
     PALM_DARK),
    ("Ketepatan Agronomi Realistis",
     "Mengintegrasikan aturan kelayakan tanah (Timing Rule), sifat pengasaman Urea, dan mitigasi plasmolisis akar muda pre-nursery yang relevan di lapangan nursery kelapa sawit.",
     PALM_PRIMARY),
    ("Kejujuran Ilmiah Akademik",
     "Membedakan dengan tegas aturan yang didukung literatur (NPK 11-7-12 riset Kasno & Anggria, 2016) dan aturan rancangan awal indikatif yang memerlukan kalibrasi SOP kebun.",
     AMBER_ACCENT),
    ("Kualitas Rekayasa Perangkat Lunak",
     "Arsitektur modern Node.js >= 22.5 dengan node:sqlite native, proteksi OWASP (CSRF, timing attack, XSS, CSV injection, brute force rate limiting), dan 100% test coverage.",
     RGBColor(99, 102, 241))
]

for i, (title, desc, color) in enumerate(recap_cards):
    row = i // 2
    col = i % 2
    c_left = Inches(0.8) + col * Inches(6.0)
    c_top = Inches(1.8) + row * Inches(2.6)
    
    add_card(slide13, c_left, c_top, Inches(5.7), Inches(2.3), bg_color=WHITE, border_color=color)
    
    tb = slide13.shapes.add_textbox(c_left + Inches(0.3), c_top + Inches(0.2), Inches(5.1), Inches(1.9))
    tf = tb.text_frame
    tf.word_wrap = True
    
    p1 = tf.paragraphs[0]
    p1.text = title
    p1.font.size = Pt(15)
    p1.font.bold = True
    p1.font.color.rgb = color
    
    p2 = tf.add_paragraph()
    p2.text = desc
    p2.font.size = Pt(11.5)
    p2.font.color.rgb = SLATE_DARK
    p2.space_before = Pt(8)
    p2.line_spacing = 1.3

# Simpan Presentasi PPTX
output_path = os.path.join(os.path.dirname(__file__), '..', 'SPK_Pemilihan_Pupuk_Sawit_Demo.pptx')
prs.save(output_path)
print(f"Presentation saved successfully to: {output_path}")

# Salin juga ke ARTIFACT_DIR agar dapat diunduh/dilihat langsung
ARTIFACT_DIR = r"C:\Users\Maulana\.gemini\antigravity\brain\790e8540-1fc0-4456-8f41-c7acfbad2ace"
artifact_pptx = os.path.join(ARTIFACT_DIR, 'SPK_Pemilihan_Pupuk_Sawit_Demo.pptx')
import shutil
shutil.copy2(output_path, artifact_pptx)
print(f"Presentation copied to artifact: {artifact_pptx}")
