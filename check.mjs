import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1300, height: 880 },
  deviceScaleFactor: 0.7,
});
page.on("pageerror", console.error);
page.setDefaultTimeout(5500);
const shot = async (name) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: name + ".png" });
};
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
async function submit(data) {
  for (const [k, v] of Object.entries(data)) {
    const a = page.locator('[name="' + k + '"]');
    if (typeof v === "number") await a.selectOption({ index: v });
    else await a.fill(v);
  }
  await page.locator("form .primary").click();
  await page.waitForTimeout(320);
}
try {
  await page.goto("http://localhost:5173", { timeout: 30000 });
  await page.waitForSelector("form,aside", { timeout: 30000 });
  if (await page.locator("[name=gym]").count()) {
    await shot("start");
    await submit({
      gym: "Club local",
      capacity: "90",
      name: "Admin",
      password: "onlytesting",
    });
  }
  await page.waitForSelector("aside");
  await shot("dashboard");
  await click("Caja");
  await click("Abrir caja");
  await submit({ opening: "100" });
  await click("Membresías");
  await click("Nuevo plan");
  await submit({ name: "Plan prueba", days: "30", price: "500" });
  await click("Miembros");
  await click("Nuevo miembro");
  await submit({ name: "Miembro prueba", doc: "111" });
  await click("Asignar o renovar");
  await submit({ plan: 1, paid: "500", method: 1 });
  await page.waitForSelector(".receipt");
  await page.keyboard.press("Escape");
  await click("Control de acceso");
  await page.locator(".scan input").fill("111");
  await click("Registrar entrada");
  await page.waitForSelector("text=Acceso permitido");
  await page.keyboard.press("Escape");
  await page.locator(".scan select").selectOption("Salida");
  await page.locator(".scan input").fill("111");
  await click("Registrar salida");
  await page.waitForSelector("text=Salida registrada");
  await page.keyboard.press("Escape");
  await click("Panel general");
  await page.setViewportSize({ width: 1024, height: 720 });
  await shot("end");
  await click("Inventario");
  await click("Nuevo producto");
  await submit({ name: "Bebida", price: "2000", cost: "1200" });
  await click("Ajustar existencias");
  await submit({ product: 1, type: 1, qty: "5", reason: "Compra" });
  await click("Ventas");
  await click("Nueva venta");
  await submit({ product: 1, qty: "2", method: 1 });
  await page.waitForSelector(".receipt");
  await page.keyboard.press("Escape");
  await click("Caja");
  await click("Cerrar caja");
  await submit({ actual: "4600" });
  await page.waitForSelector("text=Caja cerrada");
  await click("Reportes");
  await page.waitForSelector("text=Asistencia mensual");
  await click("Usuarios y roles");
  await click("Nuevo usuario");
  await submit({ name: "Terminal", password: "sample-only", role: 1 });
  await click("Cerrar sesión");
  await submit({ name: "Terminal", password: "sample-only" });
  await page.waitForSelector("text=Autoservicio");
  if ((await page.locator("nav button").count()) !== 1)
    throw new Error("Permisos");
  console.log("OK");
} catch (e) {
  console.log(e.message, await page.locator("body").innerText());
  await shot("failed");
  process.exitCode = 1;
}
await browser.close();
