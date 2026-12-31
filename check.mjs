import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import jsQR from "jsqr";
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1300, height: 880 },
  deviceScaleFactor: 0.7,
});
page.on("pageerror", console.error);
page.setDefaultTimeout(5500);
const shot = async (name) => {
  await page.waitForTimeout(400);
  if (process.env.POWERGYM_SHOTS)
    await page.screenshot({
      path: process.env.POWERGYM_SHOTS + "/" + name + ".png",
    });
};
const click = (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
async function submit(data) {
  for (const [k, v] of Object.entries(data)) {
    const a = page.locator('[name="' + k + '"]');
    if (typeof v === "number") await a.selectOption({ index: v });
    else await a.fill(v);
  }
  await page.locator("form .primary").last().click();
  await page.waitForTimeout(320);
}
try {
  await page.goto("http://localhost:5173", { timeout: 30000 });
  await page.waitForSelector("form,aside", { timeout: 30000 });
  if (await page.locator("[name=capacity]").count()) {
    await shot("start");
    await submit({
      capacity: "90",
      name: "Admin",
      password: "onlytesting",
    });
  }
  await page.waitForSelector("aside");
  await shot("dashboard");
  await click("Fidelización");
  await click("Configurar programa");
  await page.locator('[name="enabled"]').check();
  await shot("loyalty-settings");
  await click("Guardar programa");
  await click("Recompensas");
  await click("Nueva recompensa");
  await page.locator("[name=benefit]").selectOption("Días extra");
  await submit({ name: "Semana de regalo", value: "7", cost: "2" });
  await shot("rewards");
  await click("Caja");
  await click("Abrir caja");
  await submit({ opening: "100" });
  await click("Membresías");
  await click("Nuevo plan");
  await submit({ name: "Plan prueba", days: "30", price: "500" });
  await click("Miembros");
  await click("Nuevo miembro");
  await shot("member");
  await submit({ name: "Miembro prueba", doc: "111", phone: "3000000000" });
  await click("Contacto");
  await page.locator("[name=consent]").check();
  await click("Guardar preferencias");
  await click("Comunicaciones");
  await page.locator(".message-list button").first().waitFor();
  await shot("communication");
  await click("Automatizaciones");
  if ((await page.locator(".rule-list .rule").count()) !== 9)
    throw Error("Reglas incompletas");
  await shot("automation");
  await page
    .locator(".rule-list .rule")
    .filter({ hasText: "Bienvenida" })
    .click();
  await page
    .locator("[name=body]")
    .fill("¡Hola {nombre}! Bienvenido a PowerGym.");
  await shot("template");
  await click("Guardar automatización");
  await page.getByRole("button", { name: /Bandeja ·/ }).click();
  await page.locator(".message-list button").first().click();
  await page
    .getByText("¡Hola Miembro prueba! Bienvenido a PowerGym.", { exact: true })
    .waitFor();
  await page.evaluate(() => {
    window.open = (url) => {
      window.commChat = url;
    };
  });
  await click("Preparar en WhatsApp");
  await page.waitForFunction(() =>
    window.commChat?.startsWith("https://wa.me/573000000000?text="),
  );
  await click("Ya lo envié");
  await click("Historial");
  await page
    .locator(".message-list")
    .getByText("Enviado manualmente", { exact: true })
    .waitFor();
  await click("Miembros");
  await click("Ver perfil");
  await click("Carné QR");
  await click("Generar QR");
  async function readPass() {
    await page.getByRole("button", { name: "Imprimir carné" }).waitFor();
    const pixels = await page.locator(".pass > svg").evaluate(async (svg) => {
      const img = new Image();
      img.src =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 416;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, 416, 416);
      return Array.from(ctx.getImageData(0, 0, 416, 416).data);
    });
    const code = jsQR(new Uint8ClampedArray(pixels), 416, 416)?.data;
    if (!/^PG[A-F0-9]{32}$/.test(code)) throw Error("QR ilegible");
    return code;
  }
  const old = await readPass();
  await click("Reemplazar QR");
  await click("Confirmar reemplazo");
  await page.getByRole("button", { name: "Imprimir carné" }).waitFor();
  const token = await readPass();
  if (token === old) throw Error("QR sin reemplazar");
  const downloaded = page.waitForEvent("download");
  await click("Descargar QR");
  const image = await downloaded;
  if (!image.suggestedFilename().endsWith(".png"))
    throw Error("Descarga incorrecta");
  await page.locator(".pass-actions canvas").evaluate((canvas) => {
    window.testCard = canvas.toDataURL();
    window.present = false;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const img = new Image();
        img.src = window.testCard;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 480;
        const stream = c.captureStream(10);
        window.testStream = stream;
        const draw = () => {
          if (stream.active) {
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, 480, 480);
            if (window.present) ctx.drawImage(img, 0, 0, 480, 480);
            requestAnimationFrame(draw);
          }
        };
        draw();
        return stream;
      },
    });
  });
  await page.evaluate(() => {
    window.open = (url) => {
      window.testChat = url;
      return null;
    };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        write: async (items) => {
          window.testCopy = await items[0].getType("image/png");
        },
      },
    });
  });
  await click("Abrir WhatsApp");
  await page.waitForFunction(
    () =>
      window.testChat === "https://wa.me/573000000000" &&
      window.testCopy?.size > 0,
  );
  // Exercise the native injection in an isolated page without contacting WhatsApp.
  const fixture = await browser.newPage();
  const caption = "PowerGym · Tu carné de acceso · B17ACD01";
  const phone = "573000000000";
  await fixture.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<main id="main"><footer><div contenteditable="true" role="textbox">Otro chat</div></footer></main>',
    }),
  );
  await fixture.goto(
    "https://web.whatsapp.com/send?" +
      new URLSearchParams({ phone, text: caption }),
  );
  await fixture.evaluate(() => {
    window.received = [];
    document.addEventListener("paste", (e) => {
      const file = e.clipboardData.files[0];
      const reader = new FileReader();
      reader.onload = () => window.received.push([file.name, reader.result]);
      reader.readAsDataURL(file);
    });
  });
  const imageData = await page.evaluate(
    async () =>
      new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(window.testCopy);
      }),
  );
  const script = readFileSync(
    new URL("./src-tauri/src/whatsapp.js", import.meta.url),
    "utf8",
  );
  await fixture.addScriptTag({
    content:
      "(" +
      script +
      "\n)(" +
      JSON.stringify({ phone, caption, png: imageData.split(",")[1] }) +
      ");",
  });
  await fixture.waitForTimeout(650);
  if (await fixture.evaluate(() => window.received.length))
    throw Error("Chat equivocado");
  await fixture.locator("[role=textbox]").fill(caption);
  await fixture.waitForFunction(() => window.received.length);
  await fixture.waitForTimeout(550);
  if (
    JSON.stringify(await fixture.evaluate(() => window.received)) !==
    JSON.stringify([["PowerGym-QR.png", imageData]])
  )
    throw Error("Adjunto QR incorrecto");
  await fixture.close();
  await shot("card");
  await click("Volver al perfil");
  await click("Asignar o renovar");
  await page.locator("[name=plan]").selectOption({ index: 1 });
  await shot("subscribe");
  await click("Pago total");
  if ((await page.locator("[name=paid]").inputValue()) !== "500")
    throw Error("Pago total incorrecto");
  await submit({ paid: "300", method: 1 });
  await page.waitForSelector(".receipt");
  await page.keyboard.press("Escape");
  await click("Ver perfil");
  await click("Abonar");
  await click("Pago total");
  if ((await page.locator("[name=amount]").inputValue()) !== "200")
    throw Error("Saldo incorrecto");
  await submit({ method: 1 });
  await page.waitForSelector(".receipt");
  await page.keyboard.press("Escape");
  await click("Control de acceso");
  await click("Configurar");
  await shot("gate-settings");
  if ((await page.locator("[name=ask_minutes]").inputValue()) !== "120")
    throw Error("Plazo inicial incorrecto");
  await submit({
    delay: "4",
    ask_minutes: process.env.POWERGYM_LONG ? "1" : "120",
  });
  await page.locator(".scan input").fill(old);
  await click("Registrar");
  await page.waitForSelector("text=Acceso denegado");
  await click("Pausar cámara");
  await click("Activar cámara");
  await page.waitForFunction(() => window.testStream?.active);
  await page.evaluate(() => (window.present = true));
  await page.waitForSelector(".gate-result.green");
  await page.locator(".workspace main").evaluate((el) => (el.scrollTop = 0));
  await shot("gate-in");
  await page.locator(".scan input").fill("111");
  await click("Registrar");
  await page.waitForSelector("text=Lectura repetida");
  await page.waitForTimeout(process.env.POWERGYM_LONG ? 60000 : 4500);
  if (
    await page
      .locator("td[data-field=status]")
      .getByText("Salida", { exact: true })
      .count()
  )
    throw Error("QR continuo duplicado");
  await page.evaluate(() => (window.present = false));
  await page.waitForTimeout(1700);
  await page.evaluate(() => (window.present = true));
  if (process.env.POWERGYM_LONG) {
    const question = page.locator(".gate-question");
    await question.waitFor();
    await shot("gate-confirm");
    await question.waitFor({ state: "detached", timeout: 12500 });
    if ((await page.locator("td[data-field=status]").count()) !== 2)
      throw Error("La espera alteró el historial");
    await page.locator(".scan input").fill("111");
    await click("Registrar");
    await question.getByRole("button", { name: /Salida Terminé/ }).click();
  }
  await page.waitForSelector(".gate-result.blue");
  await shot("gate-out");
  if (
    (await page
      .locator("td[data-field=status]")
      .getByText("Salida", { exact: true })
      .count()) !== 1
  )
    throw Error("Salida incorrecta");
  await page.evaluate(() => (window.present = false));
  await click("Fidelización");
  await shot("loyalty");
  await click("Ver puntos");
  await page
    .locator(".club-balance strong")
    .getByText("2 pts", { exact: true })
    .waitFor();
  await shot("wallet");
  await click("Canjear");
  await page.locator(".club-form input[type=checkbox]").check();
  await click("Confirmar canje");
  await page
    .locator(".club-balance strong")
    .getByText("0 pts", { exact: true })
    .waitFor();
  await page.getByText("Cupones para la próxima membresía").waitFor();
  await page.keyboard.press("Escape");
  await click("Panel general");
  await page.setViewportSize({ width: 1024, height: 720 });
  await shot("end");
  await click("Inventario");
  await click("Nuevo proveedor");
  await submit({ name: "Distribuidora", phone: "555" });
  for (const [name, price, cost] of [
    ["Bebida", "2000", "1200"],
    ["Barra", "1000", "500"],
  ]) {
    await click("Nuevo producto");
    await submit({ name, price, cost, supplier_id: 1 });
    await click("Ajustar existencias");
    await submit({
      product: 1,
      type: 1,
      qty: "5",
      reason: "Compra",
      lot: name + "-1",
      method: 2,
    });
  }
  await click("Ajustar existencias");
  await submit({ product: 1, type: 2, qty: "1", reason: "Ajuste", number: 1 });
  await click("Ventas");
  await click("Nueva venta");
  await page.getByRole("button", { name: /Bebida/ }).click();
  await click("Sumar Bebida");
  await page.getByRole("button", { name: /Barra/ }).click();
  await page.locator(".grand").getByText("$5.000").waitFor();
  await page.getByPlaceholder("Importe exacto").fill("10000");
  await page.evaluate(() => (window.present = true));
  await page.waitForSelector(".gate-notice .green");
  if (
    !(await page
      .getByPlaceholder("Importe exacto")
      .evaluate((el) => el.value === "10000" && document.activeElement === el))
  )
    throw Error("Escaneo interrumpió el cobro");
  await page.locator(".grand").getByText("$5.000").waitFor();
  await shot("sale");
  await page.evaluate(() => {
    window.present = false;
    window.testStream.getVideoTracks()[0].dispatchEvent(new Event("ended"));
  });
  await page.waitForFunction(() => !window.testStream.active);
  await page.waitForFunction(() => window.testStream.active, undefined, {
    timeout: 10000,
  });
  await click("Cobrar venta");
  await page.waitForSelector(".receipt");
  if ((await page.locator(".ticket-line").count()) !== 2)
    throw Error("Detalle de venta incompleto");
  await page.keyboard.press("Escape");
  await click("Devolver");
  await click("Sumar Barra");
  await page.locator("[name=destination]").selectOption("yes");
  await page.locator("[name=reason]").fill("Cambio");
  await shot("refund");
  await click("Confirmar devolución");
  await page.waitForSelector(".receipt");
  await page.keyboard.press("Escape");
  await click("Finanzas");
  await page.getByText("$2.100", { exact: true }).waitFor();
  await page.getByText("$8.500", { exact: true }).waitFor();
  await shot("finance");
  await click("Caja");
  await click("Registrar movimiento");
  await submit({ type: 2, name: "Transporte", amount: "300", method: 1 });
  await click("Revertir");
  await submit({ reason: "Duplicado" });
  await page.waitForSelector(".receipt");
  await page.keyboard.press("Escape");
  await click("Cerrar caja");
  await page.locator("[name=actual]").fill("4600");
  await shot("close");
  await submit({ actual: "4600" });
  await page.waitForSelector("text=Caja cerrada");
  await click("Reportes");
  await page.waitForSelector("text=Asistencia mensual");
  await page.getByText("Falta historial").waitFor();
  await click("Cambiar tema");
  for (const [section, action, fields] of [
    [
      "Promociones",
      "Nueva promoción",
      { name: "Ahorro", code: "TEST", kind: 1, value: "10" },
    ],
    ["Entrenadores", "Nuevo entrenador", { name: "Entrenador prueba" }],
    ["Equipamiento", "Nuevo equipo", { name: "Bicicleta", state: 1 }],
    [
      "Equipamiento",
      "Registrar mantenimiento",
      { machine: 1, state: 2, details: "Revisión" },
    ],
    [
      "Clases",
      "Nueva clase",
      {
        name: "Funcional",
        trainer: 1,
        date: "2030-02-01T10:00",
        capacity: "2",
      },
    ],
    ["Clases", "Gestionar reserva", { class: 1, member: 1 }],
    [
      "Configuración",
      "Editar configuración",
      { capacity: "100", renew_days: "30", idle_days: "9" },
    ],
  ]) {
    await click(section);
    await click(action);
    await submit(fields);
    await page.waitForSelector(".flow", { state: "detached" });
  }
  await click("Cambiar tema");
  await click("Miembros");
  await click("Ver perfil");
  await click("Editar");
  await submit({ trainer: 1 });
  await page.getByText("Perfil del miembro").waitFor();
  await page.keyboard.press("Escape");
  await click("Entrenadores");
  await click("Sesión individual");
  await submit({ member: 1, name: "Trabajo de fuerza", weeks: "2" });
  await page.getByText("Trabajo de fuerza", { exact: true }).waitFor();
  await shot("agenda");
  await click("Semana siguiente");
  await page.getByText("Trabajo de fuerza", { exact: true }).waitFor();
  await click("Rutinas");
  await click("Asignar rutina");
  await page.locator("[name=member]").selectOption({ index: 1 });
  await page.locator("[name=name]").fill("Fuerza · Bloque 1");
  await page.getByLabel("Ejercicio 1").fill("Remo");
  await click("Añadir ejercicio");
  await page.getByLabel("Ejercicio 2").fill("Press");
  await page.locator(".sport-tabs button").nth(2).click();
  await click("Añadir ejercicio");
  await page.getByLabel("Ejercicio 1").fill("Sentadilla");
  await page.locator(".sport-tabs button").first().click();
  await shot("routine");
  await page.locator(".routine-editor .primary").click();
  await page.getByText("Sentadilla", { exact: true }).waitFor();
  await shot("workout");
  await click("Crear versión");
  await page.locator("[name=name]").fill("Fuerza · Bloque 2");
  await page.locator(".routine-editor .primary").click();
  await page.getByText("Fuerza · Bloque 2", { exact: true }).last().waitFor();
  await page.keyboard.press("Escape");
  await page.getByText("Fuerza · Bloque 1", { exact: true }).waitFor();
  await click("Progreso físico");
  await click("Registrar medición");
  await submit({ member: 1, kg: "75.5", waist: "84", measured: "2025-01-01" });
  await click("Registrar medición");
  await submit({ waist: "81.5" });
  await page.getByLabel("Medida del gráfico").selectOption("waist");
  await page.getByText("-2,5 cm", { exact: true }).waitFor();
  await shot("progress");
  await click("Notificaciones");
  await page.locator(".notice").filter({ hasText: "Miembro prueba" }).click();
  await page.getByText("Perfil del miembro").waitFor();
  await page.keyboard.press("Escape");
  await click("Clases");
  await click("Gestionar reserva");
  for (const k of ["class", "member"])
    await page.locator("[name=" + k + "]").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Cancelar reserva" }).waitFor();
  await shot("reserve");
  await page.keyboard.press("Escape");
  await page.locator('[title="Cambiar tema"]').click();
  const modules = await page
    .locator("nav button")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")));
  if (modules.length < 20) throw Error("Faltan módulos");
  for (const name of modules) {
    await page
      .locator("nav")
      .getByRole("button", { name, exact: true })
      .click();
    await page.locator(".heading h1").filter({ hasText: name }).waitFor();
    await page.waitForTimeout(240);
    if (
      await page
        .locator("main")
        .evaluate((el) => el.scrollWidth > el.clientWidth + 2)
    )
      throw Error("Desbordamiento en " + name);
    if (process.env.POWERGYM_SHOTS) await shot("module-" + name);
  }
  await click("Miembros");
  await page
    .locator('td[data-field="name"]')
    .first()
    .click({ button: "right" });
  await page.getByText("Filtrar por este valor", { exact: true }).click();
  await click("Limpiar");
  await click("Nuevo miembro");
  await page.locator("[name=name]").fill("Sin guardar");
  await page.keyboard.press("Escape");
  await click("Descartar");
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
  await page.keyboard.press("Control+k");
  await page.locator(".palette input").fill("miémbro prueba");
  await page.keyboard.press("Enter");
  await page.locator(".profile-tabs").waitFor();
  await shot("profile");
  for (const name of ["Pagos", "Asistencia", "Rutinas", "Progreso", "Resumen"])
    await page
      .locator(".profile-tabs")
      .getByText(name, { exact: true })
      .click();
  await page.keyboard.press("Escape");
  await page.locator('[title="Cambiar tema"]').click();
  await click("Usuarios y roles");
  await click("Nuevo usuario");
  await page.locator("[name=role]").selectOption("Entrenador");
  await page.locator("[name=physical]").check();
  await submit({ name: "Coach", password: "sample-only", trainer: 1 });
  await click("Editar vínculo");
  if (!(await page.locator("[name=physical]").isChecked()))
    throw Error("Permiso perdido");
  await submit({ trainer: 1 });
  await click("Permisos");
  await page.locator(".permission-grid [name=routine]").uncheck();
  await shot("permissions");
  await click("Guardar permisos");
  await page.waitForSelector(".permission-grid", { state: "detached" });
  await click("Auditoría");
  await page.locator(".table tbody tr").first().waitFor();
  await page.getByTitle("Página siguiente").click();
  await page
    .getByText(/Página 2 de/)
    .first()
    .waitFor();
  await page.getByTitle("Página anterior").click();
  await page.locator(".table[aria-busy=false]").first().waitFor();
  const download = page.waitForEvent("download");
  await click("CSV");
  const exported = readFileSync(await (await download).path(), "utf8");
  if (exported.split("\r\n").length <= 11)
    throw Error("Exportación de auditoría incompleta");
  await click("Ver detalle");
  await page.getByText("Acciones restringidas", { exact: true }).waitFor();
  await shot("journal");
  await page.keyboard.press("Escape");
  await click("Seguridad de mi cuenta");
  await page
    .getByRole("button", { name: /Generar código de recuperación/ })
    .click();
  await submit({ current: "onlytesting" });
  const token2 = await page.locator(".recovery-secret").innerText();
  await click("Ya lo guardé");
  await click("Cerrar sesión");
  await click("Olvidé mi contraseña");
  await submit({
    name: "Admin",
    token: token2,
    password: "test-changed",
    repeat: "test-changed",
  });
  await page.getByText(/Contraseña actualizada/).waitFor();
  await submit({ name: "Admin", password: "test-changed" });
  await click("Usuarios y roles");
  await click("Nuevo usuario");
  await submit({ name: "Terminal", password: "sample-only", role: 1 });
  await click("Cerrar sesión");
  await submit({ name: "Coach", password: "sample-only" });
  await click("Rutinas");
  if (await page.getByRole("button", { name: "Asignar rutina" }).count())
    throw Error("Permiso no aplicado");
  await click("Entrenadores");
  await page.getByText("Trabajo de fuerza", { exact: true }).waitFor();
  await click("Progreso físico");
  await click("Ver evolución");
  await page.getByLabel("Medida del gráfico").waitFor();
  await click("Cerrar sesión");
  await submit({ name: "Terminal", password: "sample-only" });
  await page.waitForSelector("text=Autoservicio");
  if (await page.locator("nav button").count())
    throw Error("Permisos de quiosco");
  await page.waitForFunction(() => window.testStream.active);
  await shot("kiosk");
  await click("Salir del quiosco");
  await submit({ current: "incorrecta" });
  await page.getByText("La contraseña actual es incorrecta").waitFor();
  await submit({ current: "sample-only" });
  await page.waitForSelector("[name=password]");
  await page.waitForFunction(() => !window.testStream.active);
  console.log("OK");
} catch (e) {
  console.log(e.message, await page.locator("body").innerText());
  await shot("failed");
  process.exitCode = 1;
}
await browser.close();
