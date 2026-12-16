import { config } from "./config.js";
import { app } from "./app.js";
import { iniciarWorkerConfirmacoes, fecharWorkerConfirmacoes } from "./lib/confirmacaoOutbox.js";

const servidor = app.listen(config.PORT, () => console.log(`API do ProEstudo ouvindo na porta ${config.PORT}`));
iniciarWorkerConfirmacoes();

function encerrar() {
  servidor.close(async () => {
    await fecharWorkerConfirmacoes();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", encerrar);
process.on("SIGINT", encerrar);
