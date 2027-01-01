// SenseAble Phonics — teacher page print button.
const btn = document.getElementById('printManual');
if (btn) {
  btn.addEventListener('click', () => {
    document.body.classList.add('print-manual');
    const clean = () => {
      document.body.classList.remove('print-manual');
      window.removeEventListener('afterprint', clean);
    };
    window.addEventListener('afterprint', clean);
    setTimeout(() => window.print(), 60);
    setTimeout(clean, 60000);
  });
}
