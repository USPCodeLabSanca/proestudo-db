import { PageHeader } from "../../components/ui/Ui";

// Placeholder das telas que outras pessoas do time estão fazendo (Visão geral, Agenda, Relatórios).
function EmConstrucao({ titulo }) {
  return <PageHeader caminho={[titulo]} titulo={titulo} subtitulo="Esta tela ainda está em construção." />;
}

export default EmConstrucao;
