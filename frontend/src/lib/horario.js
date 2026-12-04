/** Converte duas horas locais (HH:MM) em minutos decorridos no mesmo dia. */
export function calcularDuracaoMinutos(horaInicio, horaFim) {
  const formato = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!formato.test(horaInicio ?? "") || !formato.test(horaFim ?? "")) return null;

  const [horaI, minutoI] = horaInicio.split(":").map(Number);
  const [horaF, minutoF] = horaFim.split(":").map(Number);
  const inicio = horaI * 60 + minutoI;
  const fim = horaF * 60 + minutoF;
  const duracao = fim - inicio;

  return duracao > 0 ? duracao : null;
}

export function formatarDuracaoMinutos(minutos) {
  if (!Number.isInteger(minutos) || minutos <= 0) return "—";
  const horas = Math.floor(minutos / 60);
  const restantes = minutos % 60;
  if (horas && restantes) return `${horas}h ${restantes}min`;
  if (horas) return `${horas}h`;
  return `${restantes} min`;
}
