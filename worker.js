
const ALLOWED_ORIGIN = "https://lincarter208-beep.github.io";
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    const allowedOrigin = origin === ALLOWED_ORIGIN
      ? origin
      : ALLOWED_ORIGIN;

    const cors = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };

    const respond = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: {
          ...cors,
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      });

    if (request.method === "OPTIONS") {
      if (origin && origin !== ALLOWED_ORIGIN) {
        return respond({ error: "Origen no autorizado" }, 403);
      }

      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    if (origin && origin !== ALLOWED_ORIGIN) {
      return respond({ error: "Origen no autorizado" }, 403);
    }

    if (request.method === "GET") {
      return respond({
        service: "L!N PEDIDOS",
        status: "online",
        version: "2.0"
      });
    }

    if (request.method !== "POST") {
      return respond({ error: "Método no permitido" }, 405);
    }

    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
      return respond({
        error: "Falta configurar Telegram en Cloudflare"
      }, 500);
    }

    const contentLength = Number(
      request.headers.get("Content-Length") || 0
    );

    if (contentLength > MAX_IMAGE_SIZE + 100000) {
      return respond({ error: "Solicitud demasiado grande" }, 413);
    }

    try {
      const form = await request.formData();

      const titulo = String(form.get("titulo") || "").trim();
      const tipo = String(form.get("tipo") || "")
        .trim()
        .toLowerCase();

      const imagen = form.get("imagen");

      if (!titulo || titulo.length > 120) {
        return respond({ error: "Título inválido" }, 400);
      }

      if (!["pelicula", "serie"].includes(tipo)) {
        return respond({ error: "Tipo inválido" }, 400);
      }

      const tipoTexto =
        tipo === "pelicula" ? "Película" : "Serie";

      const mensaje =
        "🔔 NUEVO PEDIDO - L!N PEDIDOS\n\n" +
        "🎬 Tipo: " + tipoTexto + "\n" +
        "📌 Título: " + titulo + "\n\n" +
        "⏳ Estado: Pendiente";

      const telegramURL =
        "https://api.telegram.org/bot" +
        env.TELEGRAM_BOT_TOKEN + "/";

      let telegramResponse;

      if (
        imagen &&
        typeof imagen !== "string" &&
        imagen.size > 0
      ) {
        const permitidos = [
          "image/jpeg",
          "image/png",
          "image/webp"
        ];

        if (!permitidos.includes(imagen.type)) {
          return respond({
            error: "Formato de imagen no permitido"
          }, 400);
        }

        if (imagen.size > MAX_IMAGE_SIZE) {
          return respond({
            error: "La imagen supera los 8 MB"
          }, 400);
        }

        const telegramForm = new FormData();

        telegramForm.append(
          "chat_id",
          env.TELEGRAM_CHAT_ID
        );

        telegramForm.append(
          "photo",
          imagen,
          imagen.name || "pedido.jpg"
        );

        telegramForm.append("caption", mensaje);

        telegramResponse = await fetch(
          telegramURL + "sendPhoto",
          {
            method: "POST",
            body: telegramForm
          }
        );

      } else {
        telegramResponse = await fetch(
          telegramURL + "sendMessage",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              chat_id: env.TELEGRAM_CHAT_ID,
              text: mensaje
            })
          }
        );
      }

      const result = await telegramResponse.json();

      if (!telegramResponse.ok || !result.ok) {
        return respond({
          error: "Telegram no pudo recibir el pedido"
        }, 502);
      }

      return respond({
        success: true,
        message: "Solicitud enviada correctamente"
      });

    } catch (error) {
      return respond({
        error: "Error procesando la solicitud"
      }, 500);
    }
  }
};
