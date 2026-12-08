import fs from 'node:fs';
const p = 'C:/Users/Shon/Desktop/pro/cricket-motion-studio/scripts/tmp-this-over-test.mjs';
let s = fs.readFileSync(p, 'utf8');
s = s.replace("  await page.getByRole('button', { name: /This over/i }).first().click();\n  const overElement = page.locator('[data-element-name=\"This over\"]');",
`  console.log('this-over buttons:', await page.getByRole('button', { name: /This over/i }).count());
  await page.getByRole('button', { name: /This over/i }).first().click();
  await page.waitForTimeout(1200);
  console.log('element names:', await page.locator('[data-element-name]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-element-name')).slice(-12)));
  console.log('body snippet:', (await page.locator('body').innerText()).slice(0, 700).replace(/\\n/g, ' | '));
  await page.screenshot({ path: \`\${TMP}/shots/debug-after-add.png\` });
  const overElement = page.locator('[data-element-name="This over"]');`);
fs.writeFileSync(p, s);
console.log('patched debug');
