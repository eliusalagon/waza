const cfg = window.APP_CONFIG;
const BUCKET = "mascotas";
const MAX_BYTES = 2 * 1024 * 1024;
const TIPOS_PERMITIDOS = ["image/png", "image/jpeg", "image/webp"];
const $ = (id) => document.getElementById(id);

function aviso(texto, tipo = "info") {
  $("aviso").innerHTML = "";
  const div = document.createElement("div");
  div.className = `alert alert-${tipo} rounded-4`;
  div.textContent = texto;
  $("aviso").appendChild(div);
}

const url = ((cfg && cfg.SUPABASE_URL) || "").trim();
const clave = ((cfg && cfg.SUPABASE_KEY) || "").trim();
if (!url || url.includes("TU-PROYECTO") || !clave || clave.includes("TU-CLAVE")) {
  aviso("Faltan las credenciales de Supabase. Configura config.js y vuelve a cargar la página.", "danger");
  throw new Error("config.js sin configurar");
}

const sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
let usuario = null;

function pintar(user) {
  usuario = user;
  $("vistaAcceso").classList.toggle("d-none", !!user);
  $("vistaPanel").classList.toggle("d-none", !user);
  $("zonaUsuario").classList.toggle("d-none", !user);
  $("correoUsuario").textContent = user ? user.email : "";
  if (user) cargarMascotas();
}

async function iniciar() {
  const { data } = await sb.auth.getSession();
  pintar(data.session ? data.session.user : null);
  sb.auth.onAuthStateChange((_evento, session) => pintar(session ? session.user : null));
}

$("formAcceso").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.signInWithPassword({ email: $("correo").value, password: $("clave").value });
  if (error) aviso("No se pudo iniciar sesión: " + error.message, "danger");
  else $("aviso").innerHTML = "";
});

$("btnRegistro").addEventListener("click", async () => {
  const { data, error } = await sb.auth.signUp({ email: $("correo").value, password: $("clave").value });
  if (error) return aviso("No se pudo crear la cuenta: " + error.message, "danger");
  if (!data.session) aviso("Cuenta creada. Confirma el correo e inicia sesión.", "success");
});

$("btnSalir").addEventListener("click", () => sb.auth.signOut());

function nombreSeguro(nombre) {
  return nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_");
}

$("formSubida").addEventListener("submit", async (e) => {
  e.preventDefault();
  const archivo = $("archivo").files[0];
  if (!archivo) return;
  if (!TIPOS_PERMITIDOS.includes(archivo.type)) return aviso("Solo se permiten imágenes PNG, JPG o WEBP.", "warning");
  if (archivo.size > MAX_BYTES) return aviso("La foto supera los 2 MB.", "warning");

  $("btnSubir").disabled = true;
  const ruta = `${usuario.id}/${Date.now()}-${nombreSeguro(archivo.name)}`;
  const { error: errSubida } = await sb.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type });
  if (errSubida) {
    $("btnSubir").disabled = false;
    return aviso("Error al subir la foto: " + errSubida.message, "danger");
  }

  const { error: errTabla } = await sb.from("mascotas").insert({
    nombre: $("nombreMascota").value.trim(),
    especie: $("especie").value,
    ruta,
    tipo: archivo.type
  });
  if (errTabla) {
    await sb.storage.from(BUCKET).remove([ruta]);
    $("btnSubir").disabled = false;
    return aviso("Error al guardar la mascota: " + errTabla.message, "danger");
  }

  $("formSubida").reset();
  $("btnSubir").disabled = false;
  aviso("¡Mascota registrada correctamente!", "success");
  cargarMascotas();
});

async function cargarMascotas() {
  const { data, error } = await sb.from("mascotas").select("*").order("created_at", { ascending: false });
  if (error) return aviso("No se pudo leer tus mascotas: " + error.message, "danger");

  const lista = $("lista");
  lista.innerHTML = "";
  $("vacio").classList.toggle("d-none", data.length > 0);

  data.forEach((fila) => {
    const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(fila.ruta);
    const col = document.createElement("div");
    col.className = "col-sm-6 col-lg-4";
    const tarjeta = document.createElement("div");
    tarjeta.className = "card tarjeta h-100";
    const img = document.createElement("img");
    img.className = "miniatura";
    img.src = pub.publicUrl;
    img.alt = fila.nombre;
    const cuerpo = document.createElement("div");
    cuerpo.className = "card-body d-flex flex-column gap-2";
    const titulo = document.createElement("h3");
    titulo.className = "h6 mb-0";
    titulo.textContent = `${fila.nombre} — ${fila.especie}`;
    const acciones = document.createElement("div");
    acciones.className = "d-flex gap-2 mt-auto";
    const ver = document.createElement("a");
    ver.className = "btn btn-outline-warning btn-sm";
    ver.href = pub.publicUrl;
    ver.target = "_blank";
    ver.rel = "noopener";
    ver.textContent = "Ver foto";
    const borrar = document.createElement("button");
    borrar.className = "btn btn-outline-danger btn-sm";
    borrar.textContent = "Eliminar";
    borrar.addEventListener("click", () => eliminar(fila));
    acciones.append(ver, borrar);
    cuerpo.append(titulo, acciones);
    tarjeta.append(img, cuerpo);
    col.appendChild(tarjeta);
    lista.appendChild(col);
  });
}

async function eliminar(fila) {
  if (!confirm(`¿Eliminar a "${fila.nombre}"?`)) return;
  const { error: errArchivo } = await sb.storage.from(BUCKET).remove([fila.ruta]);
  if (errArchivo) return aviso("No se pudo borrar la foto: " + errArchivo.message, "danger");
  const { error: errFila } = await sb.from("mascotas").delete().eq("id", fila.id);
  if (errFila) return aviso("No se pudo borrar el registro: " + errFila.message, "danger");
  cargarMascotas();
}

iniciar();
