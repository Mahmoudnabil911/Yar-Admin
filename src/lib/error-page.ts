export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <title>تعذر تحميل هذه الصفحة</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #fafafa; color: #111; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #4b5563; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.375rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #111; color: #fff; }
      .secondary { background: #fff; color: #111; border-color: #d1d5db; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1 id="t">تعذر تحميل هذه الصفحة</h1>
      <p id="d">حدث خطأ من جهتنا. جرّب التحديث أو عد إلى الصفحة الرئيسية.</p>
      <div class="actions">
        <button class="primary" id="r" onclick="location.reload()">حاول مجددًا</button>
        <a class="secondary" id="h" href="/">العودة للرئيسية</a>
      </div>
    </div>
  <script>try{if(localStorage.getItem('YAR_ADMIN_LANG')==='en'){var h=document.documentElement;h.lang='en';h.dir='ltr';document.title="This page didn't load";document.getElementById('t').textContent="This page didn't load";document.getElementById('d').textContent='Something went wrong on our end. You can try refreshing or head back home.';document.getElementById('r').textContent='Try again';document.getElementById('h').textContent='Go home';}}catch(e){}</script>
  </body>
</html>`;
}
