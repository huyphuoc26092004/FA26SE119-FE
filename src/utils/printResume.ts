/**
 * In / lưu PDF bản CV đúng như bản xem trước (cùng mẫu, có ảnh và ngày sinh).
 * Dùng hộp thoại in của trình duyệt: chọn "Lưu dưới dạng PDF" để có file PDF.
 */
export function printResumeHtml(html: string, title: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:794px;height:1123px;border:0;opacity:0;pointer-events:none;';
  const printCss =
    '<style>@page{size:A4;margin:0}@media print{html,body{min-height:0!important}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>';
  frame.srcdoc = html.replace(/<\/head>/i, `<title>${title.replace(/[<>&"]/g, '')}</title>${printCss}</head>`);
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return frame.remove();
    win.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
    // Ảnh nhúng cần một nhịp để vẽ xong trước khi in.
    setTimeout(() => {
      win.focus();
      win.print();
    }, 150);
  };
  document.body.appendChild(frame);
}
