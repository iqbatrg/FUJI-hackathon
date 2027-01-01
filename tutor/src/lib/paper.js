export const paperWidth = 720;
export const paperHeight = 930;
let pdfLibrary;

export function loadPdfLibrary() {
  pdfLibrary ??= import('pdfjs-dist').then(library => {
    library.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    return library;
  });
  return pdfLibrary;
}

export function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function drawPaper(canvas, example) {
  const context = canvas.getContext('2d');
  context.save();
  context.scale(canvas.width / paperWidth, canvas.height / paperHeight);
  context.fillStyle = '#fffefa';
  context.fillRect(0, 0, paperWidth, paperHeight);
  context.lineWidth = 1;
  context.strokeStyle = '#e4ebe8';
  context.beginPath();
  for (let y = example ? 180 : 52; y < paperHeight; y += 32) {
    context.moveTo(0, y);
    context.lineTo(paperWidth, y);
  }
  context.stroke();
  context.strokeStyle = '#f0d8d1';
  context.beginPath();
  context.moveTo(50, 0);
  context.lineTo(50, paperHeight);
  context.stroke();
  if (example) {
    context.fillStyle = '#346658';
    context.font = '600 17px system-ui';
    context.fillText(example.topic, 80, 56);
    context.fillStyle = '#152e27';
    let fontSize = 38;
    do {
      context.font = fontSize + 'px Georgia';
      fontSize--;
    } while (context.measureText(example.problem).width > 565 && fontSize > 18);
    context.fillText(example.problem, 82, 117);
    if (example.drawing === 'rectangle') {
      context.lineWidth = 3;
      context.strokeStyle = '#31564c';
      context.strokeRect(226, 215, 234, 120);
      context.font = '24px Georgia';
      context.fillText('5x', 332, 204);
      context.fillText('3', 475, 282);
    }
  }
  context.restore();
}

export function drawInk(canvas, strokes, clear = true) {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  if (clear) context.clearRect(0, 0, width, height);
  context.save();
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const stroke of strokes) {
    const [first, ...rest] = stroke.points;
    if (!first) continue;
    context.globalCompositeOperation = stroke.tool === 'erase' ? 'destination-out' : 'source-over';
    context.strokeStyle = stroke.tool === 'highlight' ? 'rgba(234, 193, 62, .32)' : stroke.color;
    context.lineWidth = stroke.width * width;
    context.beginPath();
    context.moveTo(first.x * width, first.y * height);
    for (const point of rest) context.lineTo(point.x * width, point.y * height);
    if (!rest.length) context.lineTo(first.x * width + 0.01, first.y * height);
    context.stroke();
  }
  context.restore();
}

export function captureSelection(paper, ink, selection) {
  if (!paper?.width || !ink?.width || !selection) return null;
  const { x, y, width, height } = selection;
  const sourceWidth = Math.round(width * paper.width);
  const sourceHeight = Math.round(height * paper.height);
  if (sourceWidth < 4 || sourceHeight < 4) return null;
  const scale = Math.min(1, 1400 / Math.max(sourceWidth, sourceHeight));
  const output = newCanvas(Math.round(sourceWidth * scale), Math.round(sourceHeight * scale));
  const context = output.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, output.width, output.height);
  for (const layer of [paper, ink]) {
    context.drawImage(layer, x * layer.width, y * layer.height, width * layer.width, height * layer.height,
      0, 0, output.width, output.height);
  }
  for (const quality of [.87, .7, .48]) {
    const image = output.toDataURL('image/jpeg', quality);
    if (image.startsWith('data:image/jpeg;') && image.length <= 1_200_000) return image;
  }
  return null;
}

export async function exportNotebook(notebook, example, pageOnly = false) {
  const { PDFDocument } = await import('pdf-lib');
  let result;
  let original;
  if (notebook.pdf) original = await PDFDocument.load(await notebook.pdf.arrayBuffer());
  if (original && !pageOnly) {
    result = original;
  } else {
    result = await PDFDocument.create();
    if (original) {
      const [copy] = await result.copyPages(original, [notebook.page - 1]);
      result.addPage(copy);
    }
  }
  const firstPage = pageOnly ? notebook.page : 1;
  const lastPage = pageOnly ? notebook.page : notebook.pageCount;
  for (let number = firstPage; number <= lastPage; number++) {
    const page = original ? result.getPage(pageOnly ? 0 : number - 1) : result.addPage([paperWidth, paperHeight]);
    const { width, height } = page.getCropBox();
    const rotation = (page.getRotation().angle % 360 + 360) % 360;
    const sideways = rotation === 90 || rotation === 270;
    const visualWidth = sideways ? height : width;
    const visualHeight = sideways ? width : height;
    if (!original) {
      const background = newCanvas(paperWidth, paperHeight);
      drawPaper(background, number === 1 ? example : null);
      page.drawImage(await result.embedPng(background.toDataURL()), { x: 0, y: 0, width, height });
    }
    if (!notebook.ink[number]?.length) continue;
    const scale = 1600 / Math.max(visualWidth, visualHeight);
    const annotation = newCanvas(Math.max(1, Math.round(visualWidth * scale)), Math.max(1, Math.round(visualHeight * scale)));
    drawInk(annotation, notebook.ink[number]);
    const natural = newCanvas(sideways ? annotation.height : annotation.width, sideways ? annotation.width : annotation.height);
    const context = natural.getContext('2d');
    context.translate(natural.width / 2, natural.height / 2);
    context.rotate(-rotation * Math.PI / 180);
    context.drawImage(annotation, -annotation.width / 2, -annotation.height / 2);
    const crop = page.getCropBox();
    page.drawImage(await result.embedPng(natural.toDataURL()), {
      x: crop.x, y: crop.y, width: crop.width, height: crop.height,
    });
    annotation.width = natural.width = 0;
  }
  const url = URL.createObjectURL(new Blob([await result.save()], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = notebook.title.replace(/[\\/:*?"<>|]/g, '_') + (pageOnly ? ' - page ' + notebook.page : '') + '.pdf';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
