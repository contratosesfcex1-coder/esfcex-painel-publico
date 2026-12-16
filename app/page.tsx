"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  Activity, CalendarClock, ClipboardList, Search, RefreshCw, ShieldCheck,
  FileText, Building2, Users, CircleAlert, FileDown, FileSpreadsheet
} from "lucide-react";

type Designacao = {
  funcao?: string | null;
  data_bi?: string | null;
  om_setor?: string | null;
  numero_bi?: string | null;
  pagina_bi?: string | null;
  posto_grad?: string | null;
  militar_nome?: string | null;
  tipo_responsabilidade?: string | null;
};

type Contrato = {
  id: string;
  ano?: number | null;
  objeto?: string | null;
  natureza?: string | null;
  situacao?: string | null;
  categoria?: string | null;
  fim_vigencia?: string | null;
  inicio_vigencia?: string | null;
  numero_contrato?: string | null;
  razao_social?: string | null;
  tipo_contrato?: string | null;
  dias_restantes?: number | null;
  valor_contratado?: number | null;
  designacoes?: Designacao[] | null;
};

type Indicadores = {
  total?: number;
  despesas?: number;
  receitas?: number;
  vigentes?: number;
  alerta_60?: number;
  alerta_90?: number;
};

type Resultado = { contratos?: Contrato[]; indicadores?: Indicadores };

let client: SupabaseClient | null = null;

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY na Vercel.");
  }
  if (!client) client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

function dataBR(v?: string | null) {
  if (!v) return "—";
  const d = new Date(v + "T00:00:00");
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

function tipo(c: Contrato) {
  return (c.tipo_contrato || c.natureza || "").toLowerCase();
}

function tipoNome(v?: string | null) {
  const s = (v || "").toLowerCase();
  return s.includes("receita") ? "Receita" : s.includes("despesa") ? "Despesa" : v || "Não informado";
}

function numeroContrato(c: Contrato) {
  const numero = (c.numero_contrato || "").trim();
  const ano = c.ano ? String(c.ano) : "";
  if (!numero) return ano ? `—/${ano}` : "—";
  const partes = numero.split("/").filter(Boolean);
  if (partes.length > 1 && ano && partes[partes.length - 1] === ano) {
    partes.pop();
  }
  if (partes.length > 0) {
    partes[0] = partes[0].replace(/^0+(?=\d)/, "");
  }
  const base = partes.join("/");
  return ano && !base.split("/").includes(ano) ? `${base}/${ano}` : base;
}

function situacao(c: Contrato) {
  if (!c.inicio_vigencia || !c.fim_vigencia) return c.situacao || "Indefinido";
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  if (new Date(c.inicio_vigencia + "T00:00:00") > hoje) return "A iniciar";
  if (new Date(c.fim_vigencia + "T00:00:00") < hoje) return "Vencido";
  return "Vigente";
}

const resp: Record<string, string> = {
  gestor: "Gestor",
  fiscal_contrato: "Fiscal do contrato",
  fiscal_tecnico: "Fiscal técnico",
  fiscal_administrativo: "Fiscal administrativo",
  fiscal_setorial: "Fiscal setorial",
  outro: "Outra função",
};

function nomeDesignacao(d: Designacao) {
  return `${d.posto_grad ? d.posto_grad + " " : ""}${d.militar_nome || "Militar não identificado"}`.trim();
}

function responsabilidade(d: Designacao) {
  return resp[d.tipo_responsabilidade || ""] || d.tipo_responsabilidade || "Responsável";
}

function dadosBI(d: Designacao) {
  if (!d.numero_bi && !d.data_bi && !d.pagina_bi) return "BI não informado";
  return [
    d.numero_bi ? `BI Nr ${d.numero_bi}` : "",
    d.data_bi ? dataBR(d.data_bi) : "",
    d.pagina_bi ? `p. ${d.pagina_bi}` : "",
  ].filter(Boolean).join(" · ");
}

function listaDesignacoesTexto(c: Contrato) {
  if (!c.designacoes?.length) return "Não há designações informadas";
  return c.designacoes.map(d =>
    `${nomeDesignacao(d)} — ${responsabilidade(d)}${d.funcao ? ` ${d.funcao}` : ""}${d.om_setor ? ` · ${d.om_setor}` : ""} · ${dadosBI(d)}`
  ).join(" | ");
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch] || ch));
}

export default function Home() {
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [indicadores, setIndicadores] = useState<Indicadores>({});
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("Todas");
  const [filtroTipo, setFiltroTipo] = useState("Todos");
  const [filtroSit, setFiltroSit] = useState("Todas");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [atualizado, setAtualizado] = useState<Date | null>(null);

  const carregar = useCallback(async (q: string) => {
    try {
      setErro("");
      const { data, error } = await db().rpc("painel_publico_contratos", { p_busca: q.trim() || null });
      if (error) throw error;
      const r = data as Resultado;
      setContratos(Array.isArray(r?.contratos) ? r.contratos : []);
      setIndicadores(r?.indicadores || {});
      setAtualizado(new Date());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao consultar dados públicos.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { carregar(""); }, [carregar]);
  useEffect(() => {
    const t = window.setTimeout(() => carregar(busca), 400);
    return () => window.clearTimeout(t);
  }, [busca, carregar]);
  useEffect(() => {
    const t = window.setInterval(() => carregar(busca), 60000);
    return () => window.clearInterval(t);
  }, [busca, carregar]);

  const categorias = useMemo(
    () => ["Todas", ...Array.from(new Set(contratos.map(c => c.categoria).filter((v): v is string => !!v))).sort()],
    [contratos]
  );

  const filtrados = useMemo(
    () => contratos.filter(c =>
      (categoria === "Todas" || c.categoria === categoria) &&
      (filtroTipo === "Todos" || (filtroTipo === "Despesa" ? tipo(c).includes("despesa") : tipo(c).includes("receita"))) &&
      (filtroSit === "Todas" || situacao(c) === filtroSit)
    ),
    [contratos, categoria, filtroTipo, filtroSit]
  );

  const exportarExcel = useCallback(() => {
    const cabecalhos = [
      "Contrato", "Empresa", "Categoria", "Tipo", "Objeto", "Valor contratado",
      "Militares designados e funções", "Boletim Interno", "Início da vigência",
      "Vencimento", "Dias restantes", "Situação"
    ];
    const linhas = filtrados.map(c => {
      const designacoes = c.designacoes?.length ? c.designacoes : [null];
      return designacoes.map((d, index) => [
        numeroContrato(c),
        c.razao_social || "Empresa não identificada",
        c.categoria || "",
        tipoNome(c.tipo_contrato || c.natureza),
        c.objeto || "",
        c.valor_contratado ?? "",
        d ? `${nomeDesignacao(d)} — ${responsabilidade(d)}${d.funcao ? ` ${d.funcao}` : ""}${d.om_setor ? ` · ${d.om_setor}` : ""}` : "Não há designações informadas",
        d ? dadosBI(d) : "",
        dataBR(c.inicio_vigencia),
        dataBR(c.fim_vigencia),
        c.dias_restantes ?? "",
        situacao(c),
      ]);
    });
    const tabela = `
      <html><head><meta charset="UTF-8"></head><body>
      <table border="1">
        <thead><tr>${cabecalhos.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
        <tbody>${linhas.map(row => `<tr>${row.map(v => `<td>${escapeHtml(v)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></body></html>`;
    const blob = new Blob(["\uFEFF", tabela], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contratos-esfcex-${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [filtrados]);

  const exportarPDF = useCallback(() => {
    // Imprime somente a tabela de contratos, sem os demais elementos da página.
    const tabelaOriginal = document.querySelector<HTMLTableElement>(".contractsTable");
    if (!tabelaOriginal) {
      window.alert("Não foi possível localizar a tabela de contratos.");
      return;
    }

    const janelaImpressao = window.open("", "_blank");
    if (!janelaImpressao) {
      window.alert("O navegador bloqueou a janela de exportação. Permita pop-ups para este site e tente novamente.");
      return;
    }

    janelaImpressao.opener = null;
    const titulo = "CONTRATOS ADMINISTRATIVOS — ESFCEx";
    const tabelaHTML = tabelaOriginal.outerHTML;

    janelaImpressao.document.open();
    janelaImpressao.document.write(`<!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>${escapeHtml(titulo)}</title>
          <style>
            @page { size: A3 landscape; margin: 10mm; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 0;
              color: #172033;
              background: #fff;
              font-family: Arial, Helvetica, sans-serif;
              font-size: 9pt;
            }
            h1 {
              margin: 0 0 12px;
              padding-bottom: 8px;
              border-bottom: 2px solid #263b59;
              color: #172033;
              font-size: 15pt;
              text-align: center;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: auto;
            }
            thead { display: table-header-group; }
            tr { break-inside: avoid; page-break-inside: avoid; }
            th, td {
              padding: 6px 5px;
              border: 1px solid #aab3c0;
              text-align: left;
              vertical-align: top;
              overflow-wrap: anywhere;
              white-space: normal;
            }
            th {
              background: #e9eef5 !important;
              color: #172033;
              font-weight: 700;
              print-color-adjust: exact;
              -webkit-print-color-adjust: exact;
            }
            .staffEntry { margin: 0 0 5px; }
            .staffEntry:last-child { margin-bottom: 0; }
            .staffEntry strong, .staffEntry span, .staffEntry small {
              display: block;
              margin: 0 0 2px;
            }
            .value { display: block; margin-top: 3px; }
            .type, .status, .days {
              color: #172033 !important;
              background: transparent !important;
              border: 0 !important;
              padding: 0 !important;
            }
            @media screen {
              body { padding: 18px; }
            }
          </style>
        </head>
        <body>
          <h1>${escapeHtml(titulo)}</h1>
          ${tabelaHTML}
        </body>
      </html>`);
    janelaImpressao.document.close();

    // Aguarda a montagem do documento antes de abrir a caixa "Salvar como PDF".
    janelaImpressao.setTimeout(() => {
      janelaImpressao.focus();
      janelaImpressao.print();
    }, 300);
  }, []);

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand">
          <div
            className="crest"
            style={{
              width: 56,
              height: 56,
              minWidth: 56,
              flex: "0 0 56px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <img
              src="/brasao-esfcex.png"
              alt="Brasão da ESFCEx"
              style={{
                display: "block",
                width: "100%",
                height: "100%",
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
                objectPosition: "center",
              }}
            />
          </div>
          <div><strong>ESFCEx</strong><small>ESCOLA DE SAÚDE E FORMAÇÃO COMPLEMENTAR DO EXÉRCITO</small></div>
        </div>
        <div className="publicTag"><ShieldCheck size={16} /> Consulta pública · Somente leitura</div>
      </header>

      <section className="intro">
        <div className="eyebrow">TRANSPARÊNCIA E ACOMPANHAMENTO</div>
        <h1>Gestão de Contratos</h1>
        <p>Acompanhamento dos contratos administrativos de despesas e receitas da ESFCEx.</p>
        <div className="connection"><span className={erro ? "dot bad" : "dot"} />{erro ? "Falha na conexão com o banco de dados" : carregando ? "Consultando banco de dados..." : "Informações atualizadas diretamente do sistema de contratos."}</div>
      </section>

      {erro && <div className="error"><CircleAlert size={18} /><span>{erro}</span><button onClick={() => carregar(busca)}>Tentar novamente</button></div>}

      <section className="stats">
        <article className="stat"><div><span>Total de contratos</span><ClipboardList /></div><strong>{carregando ? "—" : indicadores.total ?? contratos.length}</strong><small>Instrumentos cadastrados</small></article>
        <article className="stat"><div><span>Vigentes</span><Activity /></div><strong>{carregando ? "—" : indicadores.vigentes ?? "—"}</strong><small>Contratos em execução</small></article>
        <article className="stat warning"><div><span>Vencimento em até 90 dias</span><CalendarClock /></div><strong>{carregando ? "—" : indicadores.alerta_90 ?? "—"}</strong><small>Atenção ao prazo</small></article>
        <article className="stat danger"><div><span>Vencimento em até 60 dias</span><CalendarClock /></div><strong>{carregando ? "—" : indicadores.alerta_60 ?? "—"}</strong><small>Prioridade de acompanhamento</small></article>
        <article className="stat"><div><span>Despesas</span><FileText /></div><strong>{carregando ? "—" : indicadores.despesas ?? "—"}</strong><small>Contratos de despesa</small></article>
        <article className="stat"><div><span>Receitas</span><Building2 /></div><strong>{carregando ? "—" : indicadores.receitas ?? "—"}</strong><small>Contratos de receita</small></article>
      </section>

      <section className="panel">
        <div className="panelHead">
          <div><h2>Contratos administrativos</h2><p>Consulte os instrumentos, prazos de vigência e responsáveis designados.</p></div>
          <div className="panelActions">
            <button className="refresh exportButton" onClick={exportarPDF} disabled={carregando || !!erro}><FileDown size={16} /> Exportar PDF</button>
            <button className="refresh exportButton" onClick={exportarExcel} disabled={carregando || !!erro}><FileSpreadsheet size={16} /> Exportar .xls</button>
            <button className="refresh" onClick={() => carregar(busca)} disabled={carregando}><RefreshCw size={16} /> Atualizar</button>
          </div>
        </div>

        <div className="filters">
          <div className="search"><Search size={18} /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar contrato, empresa, CNPJ, objeto ou militar..." /></div>
          <select value={categoria} onChange={e => setCategoria(e.target.value)}>{categorias.map(x => <option key={x}>{x}</option>)}</select>
          <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}><option>Todos</option><option>Despesa</option><option>Receita</option></select>
          <select value={filtroSit} onChange={e => setFiltroSit(e.target.value)}><option value="Todas">Todas as situações</option><option>Vigente</option><option>Vencido</option><option>A iniciar</option><option>Indefinido</option></select>
        </div>

        <div className="tableWrap">
          <table className="contractsTable">
            <thead><tr>
              <th>Contrato</th><th>Empresa</th><th>Categoria</th><th>Tipo</th><th>Objeto / Valor</th>
              <th>Fiscais e gestores designados</th><th>Início</th><th>Vencimento</th><th>Dias restantes</th><th>Situação</th>
            </tr></thead>
            <tbody>
              {carregando ? <tr><td colSpan={10} className="empty">Carregando contratos...</td></tr> :
                filtrados.length === 0 ? <tr><td colSpan={10} className="empty">Nenhum contrato encontrado.</td></tr> :
                filtrados.map(c => {
                  const dias = c.dias_restantes ?? (c.fim_vigencia ? Math.ceil((new Date(c.fim_vigencia + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000) : null);
                  const sit = situacao(c);
                  const tp = tipoNome(c.tipo_contrato || c.natureza);
                  return (
                    <tr key={c.id}>
                      <td className="contract">{numeroContrato(c)}</td>
                      <td className="company">{c.razao_social || "Empresa não identificada"}</td>
                      <td>{c.categoria || "—"}</td>
                      <td><span className={`type ${tp.toLowerCase()}`}>{tp}</span></td>
                      <td className="object">{c.objeto || "—"}{c.valor_contratado ? <small className="value">{c.valor_contratado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</small> : null}</td>
                      <td className="staffCell">
                        {c.designacoes?.length ? c.designacoes.map((d, i) => (
                          <div className="staffEntry" key={`${c.id}-staff-${i}`}>
                            <strong>{nomeDesignacao(d)}</strong>
                            <span>{responsabilidade(d)}{d.funcao ? ` · ${d.funcao}` : ""}</span>
                            <small>{dadosBI(d)}{d.om_setor ? ` · ${d.om_setor}` : ""}</small>
                          </div>
                        )) : <span className="noStaff">Não há designações informadas</span>}
                      </td>
                      <td>{dataBR(c.inicio_vigencia)}</td>
                      <td>{dataBR(c.fim_vigencia)}</td>
                      <td><span className={dias !== null && dias <= 60 && dias >= 0 ? "days urgent" : dias !== null && dias <= 90 && dias >= 0 ? "days attention" : "days"}>{dias === null ? "—" : dias < 0 ? `Vencido há ${Math.abs(dias)} d` : `${dias} dias`}</span></td>
                      <td><span className={`status ${sit.toLowerCase().replace(" ", "-")}`}>{sit}</span></td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        <div className="tableFoot"><span>Exibindo {filtrados.length} de {contratos.length} contratos retornados.</span><span>Pesquisa por CNPJ disponível; o número não é exibido na tabela.</span></div>
      </section>

      <footer><span>ESFCEx · Sistema de Controle e Gestão de Contratos</span><span>Supabase · {atualizado ? `Atualizado em ${atualizado.toLocaleString("pt-BR")}` : "Aguardando atualização"}</span></footer>
    </main>
  );
}
