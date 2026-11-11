import { useEffect, useRef, useState } from "react";

/**
 * Executa `fn()` sempre que `chave` mudar. Mantém os dados anteriores enquanto carrega
 * (a tabela não pisca ao trocar de página) e ignora respostas atrasadas.
 * Para recarregar, inclua um contador na `chave`.
 */
export function useAsync(fn, chave) {
  const [res, setRes] = useState({ chave: null, dados: null, erro: null });
  const fnRef = useRef(fn);

  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    let ativo = true;
    fnRef
      .current()
      .then((dados) => ativo && setRes({ chave, dados, erro: null }))
      .catch((erro) => {
        // loga só o código: a mensagem do banco pode conter dados pessoais
        console.error("Erro na consulta:", erro?.code ?? "desconhecido");
        if (ativo) setRes({ chave, dados: null, erro });
      });
    return () => {
      ativo = false;
    };
  }, [chave]);

  const atual = res.chave === chave;
  return { dados: res.dados, erro: atual ? res.erro : null, carregando: !atual };
}
