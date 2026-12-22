"""
Genera public/logo-deeremax-transparente.webp a partir del logotipo oficial, quitando SOLO el fondo blanco.
No redibuja ni cambia colores. Uso: python scripts/generar-logo-transparente.py  (requiere pillow y numpy)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

PUBLIC = Path(__file__).resolve().parent.parent / 'public'
LADO = 1024

img = Image.open(PUBLIC / 'logo-deeremax.png').convert('RGB').resize((LADO, LADO), Image.LANCZOS)
rgb = np.asarray(img).astype(float) / 255
bruto = 1 - rgb.min(axis=2)  # 0 = blanco puro
bruto[bruto < 0.07] = 0  # ruido casi blanco del fondo
# Opacidad del borde relativa al color sólido vecino (así el amarillo no queda traslúcido).
vecino = Image.fromarray((bruto * 255).astype('uint8')).filter(ImageFilter.MaxFilter(9))
alfa = np.clip(bruto / np.maximum(np.asarray(vecino) / 255 * 0.86, 0.35), 0, 1)
# Se descuenta el blanco mezclado en los bordes para que no quede halo sobre fondos oscuros.
a = np.maximum(alfa, 1e-3)[..., None]
color = np.clip((rgb - (1 - a)) / a, 0, 1)
Image.fromarray((np.dstack([color, alfa]) * 255).round().astype('uint8'), 'RGBA').save(PUBLIC / 'logo-deeremax-transparente.webp', quality=90, method=6)
