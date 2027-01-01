import katex from 'katex';

export default function MathText({ text }) {
  return text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g).map((part, index) => {
    if (index % 2 === 0) return part;
    const display = part.startsWith('$$') || part.startsWith('\\[');
    const offset = part.startsWith('$') && !display ? 1 : 2;
    const html = katex.renderToString(part.slice(offset, -offset), {
      displayMode: display, throwOnError: false, trust: false, maxExpand: 300, maxSize: 8,
    });
    return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />;
  });
}
