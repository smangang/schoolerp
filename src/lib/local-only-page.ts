// Self-contained on purpose: while the portal is closed, visitors cannot load its
// stylesheets, fonts or scripts either.

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

export function localOnlyPage(schoolName: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>School Portal is in Local-Only Mode</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #1d3c8f; color: #fff;
         font: 18px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 32rem; padding: 2rem; }
  h1 { font-size: 2rem; line-height: 1.2; margin: 0 0 1rem; text-wrap: balance; }
  p { margin: 0 0 .75rem; color: #dbe4ff; }
</style>
</head>
<body>
<main>
  <h1>School Portal is in Local-Only Mode</h1>
  <p>${escape(schoolName)} is not accepting visits from the internet right now.</p>
  <p>Check back during school hours, or visit the school office. On the school Wi-Fi the portal works as usual.</p>
</main>
</body>
</html>`
}
