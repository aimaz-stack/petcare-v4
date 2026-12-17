// Adjuntos del historial: lista blanca de tipos. Solo documentos e imágenes;
// cualquier otro (php, js, exe, html, svg...) se rechaza aunque se renombre,
// porque además de la extensión se comprueban los primeros bytes del archivo.
// El backend deberá repetir esta misma validación: la del navegador no basta.
export const tamanoMaximoArchivo = 2 * 1024 * 1024;
export const aceptarArchivos =
  '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';

const tipos: { mime: string; extensiones: string[]; firma: (b: Uint8Array) => boolean }[] = [
  { mime: 'application/pdf', extensiones: ['pdf'], firma: (b) => texto(b, 0, 5) === '%PDF-' },
  {
    mime: 'image/jpeg',
    extensiones: ['jpg', 'jpeg'],
    firma: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mime: 'image/png',
    extensiones: ['png'],
    firma: (b) => b[0] === 0x89 && texto(b, 1, 4) === 'PNG',
  },
  {
    mime: 'image/webp',
    extensiones: ['webp'],
    firma: (b) => texto(b, 0, 4) === 'RIFF' && texto(b, 8, 12) === 'WEBP',
  },
];
function texto(b: Uint8Array, desde: number, hasta: number) {
  return String.fromCharCode(...b.slice(desde, hasta));
}

/** Devuelve el tipo MIME real si el archivo está permitido, o un mensaje de error. */
export function validarArchivo(
  nombre: string,
  tamano: number,
  cabecera: Uint8Array,
): { mime: string } | { error: string } {
  const extension = nombre.toLowerCase().split('.').pop() ?? '';
  const tipo = tipos.find((t) => t.extensiones.includes(extension));
  if (!tipo || nombre.split('.').length < 2)
    return { error: 'Solo se admiten archivos PDF, JPG, PNG o WebP.' };
  if (!tipo.firma(cabecera)) return { error: 'El contenido del archivo no coincide con su tipo.' };
  if (tamano > tamanoMaximoArchivo) return { error: 'El archivo no puede superar 2 MB.' };
  return { mime: tipo.mime };
}

/** Cabecera de un data URL (base64) para comprobar su firma. */
export function cabeceraDataUrl(url: string): Uint8Array {
  const base64 = url.slice(url.indexOf(',') + 1, url.indexOf(',') + 1 + 24);
  try {
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  } catch {
    return new Uint8Array();
  }
}
