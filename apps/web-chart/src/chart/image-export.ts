// Chart image export (UI-14): the active chart as a PNG, made in the browser.
// KLineChart draws the chart and its overlays (drawings, indicator lines and
// markers) into a picture; a small caption (instrument, timeframe, the UTC
// time of the export) is stamped in the top-right corner. The image has the
// chart's own pixel size. Nothing goes to the server and nothing is stored.

import type { Chart } from 'klinecharts';

const pad = (n: number) => String(n).padStart(2, '0');

/** `2026-12-02 17:30` in UTC. */
function utcMinute(at: Date): string {
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())} ${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`;
}

/** The download's name, for example `BTCUSD-1h-2026-12-02-1730.png`: letters, digits and dashes only. */
export function exportFileName(instrument: string, timeframe: string, at: Date): string {
  const clean = (text: string) => text.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const stamp = utcMinute(at).replace(' ', '-').replace(':', '');
  return `${clean(instrument)}-${clean(timeframe)}-${stamp}.png`;
}

/** The caption stamped on the image. */
export function exportCaption(instrument: string, timeframe: string, at: Date): string {
  return `${instrument} · ${timeframe} · ${utcMinute(at)} UTC`;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('the chart picture could not be read'));
    image.src = url;
  });
}

/** The chart as a PNG with the caption on it, at the picture's own size. */
export async function chartPng(chart: Pick<Chart, 'getConvertPictureUrl'>, caption: string, scale: number): Promise<Blob> {
  const picture = await loadImage(chart.getConvertPictureUrl(true, 'png', '#ffffff'));
  const canvas = document.createElement('canvas');
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('this browser cannot make the image');
  ctx.drawImage(picture, 0, 0);
  const size = 12 * scale;
  ctx.font = `${size}px system-ui, sans-serif`;
  const width = ctx.measureText(caption).width;
  const margin = 8 * scale;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(canvas.width - width - margin * 2, 0, width + margin * 2, size + margin);
  ctx.fillStyle = '#374151';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(caption, canvas.width - margin, margin / 2);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob === null ? reject(new Error('the image could not be made')) : resolve(blob)), 'image/png'));
}

/** Starts a download of the blob under this name. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
