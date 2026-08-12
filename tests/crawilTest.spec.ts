import { test, expect } from '@playwright/test';

test('Crawler: Mapear páginas 404 e downloads quebrados', async ({ page, request }) => {
  // Aumenta o timeout do teste
  test.setTimeout(3000000); // 20 minutos

  const urlInicial = 'https://transparenciahomolog.coinpel.com.br/';
  const dominioEstrito = 'transparenciahomolog.coinpel.com.br';

  const paginasVisitadas = new Set<string>();
  const filaParaVisitar: string[] = [urlInicial];

  // Lista específica para acumular TUDO que der erro (Páginas 404/500 ou Downloads falhos)
  const relatorioErros: Array<{ url: string; tipo: string; statusOuErro: string | number }> = [];
  const relatorioSucesso: Array<{ url: string; tipo: string; status: number }> = [];

  console.log(`🚀 Iniciando Crawler com detecção de 404 e falhas a partir de: ${urlInicial}\n`);

  while (filaParaVisitar.length > 0) {
    const urlAtual = filaParaVisitar.shift()!;

    if (paginasVisitadas.has(urlAtual)) continue;
    paginasVisitadas.add(urlAtual);

    console.log(`📁 [Processando ${paginasVisitadas.size} | Restante na Fila: ${filaParaVisitar.length}] URL: ${urlAtual}`);

    // Verifica se a URL é de um arquivo estático
    const eArquivo = urlAtual.match(/\.(pdf|xml|xls|xlsx|doc|docx|zip|csv|png|jpg)$/i);

    if (eArquivo) {
      // ==========================================
      // 1. CHECAGEM DE ARQUIVOS (PDF, XLS, XML)
      // ==========================================
      try {
        const response = await request.head(urlAtual, { timeout: 8000 }).catch(() => null);
        const statusCode = response ? response.status() : 0;

        if (!response || statusCode >= 400) {
          console.error(`  ❌ ERRO DE DOWNLOAD (${statusCode}): ${urlAtual}`);
          relatorioErros.push({ url: urlAtual, tipo: 'Arquivo/Download Quebrado', statusOuErro: statusCode || 'Sem resposta HTTP' });
        } else {
          console.log(`  ✅ Download OK (${statusCode}): ${urlAtual}`);
          relatorioSucesso.push({ url: urlAtual, tipo: 'Arquivo/Download', status: statusCode });
        }
      } catch (err: any) {
        relatorioErros.push({ url: urlAtual, tipo: 'Arquivo/Download Quebrado', statusOuErro: err.message });
      }

    } else {
      // ==========================================
      // 2. NAVEGAÇÃO DE PÁGINAS (Com checagem de 404/500)
      // ==========================================
      try {
        const response = await page.goto(urlAtual, { waitUntil: 'domcontentloaded', timeout: 12000 });
        const statusCode = response ? response.status() : 0;

        // SE A PÁGINA FOR 404, 500 OU NÃO RESPONDER:
        if (!response || statusCode >= 400) {
          console.error(`  ❌ PÁGINA COM ERRO (${statusCode}): ${urlAtual}`);
          relatorioErros.push({ url: urlAtual, tipo: 'Página Web (Erro HTTP)', statusOuErro: statusCode });
          
          // Se deu 404/500, não tenta extrair os links de dentro dela, pula para a próxima!
          continue; 
        }

        relatorioSucesso.push({ url: urlAtual, tipo: 'Página Web', status: statusCode });

        // Extrai apenas links internos para continuar o crawler
        const novosLinks = await page.evaluate((dominio) => {
          const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'));
          
          return anchors
            .map(a => a.href)
            .filter(href => {
              // 1. Filtro rígido de subdomínio (descarta facebook, projus, etc.)
              const eDoSubdominio = href.includes(dominio);
              
              // 2. Filtro de protocolos irrelevantes
              const eValido = !href.startsWith('mailto:') && 
                               !href.startsWith('tel:') && 
                               !href.includes('#');

              return eDoSubdominio && eValido;
            });
        }, dominioEstrito);

        // Adiciona à fila de varredura
        for (const link of novosLinks) {
          if (!paginasVisitadas.has(link) && !filaParaVisitar.includes(link)) {
            filaParaVisitar.push(link);
          }
        }

      } catch (error: any) {
        console.error(`  ❌ FALHA AO CARREGAR PÁGINA: ${urlAtual}`);
        relatorioErros.push({ url: urlAtual, tipo: 'Página Web (Crash/Timeout)', statusOuErro: error.message });
      }
    }
  }

  // ==========================================
  // RELATÓRIOS FINAIS
  // ==========================================
  console.log('\n========================================');
  console.log('📊 RESUMO DO MAPEAMENTO');
  console.log('========================================');
  console.log(`Total de URLs processadas: ${paginasVisitadas.size}`);
  console.log(`Sucessos: ${relatorioSucesso.length}`);
  console.log(`Erros (404 / Downloads falhos): ${relatorioErros.length}`);

  if (relatorioErros.length > 0) {
    console.log('\n❌ TABELA DE ERROS E ENTRADAS COM FALHA (404/Downloads):');
    console.table(relatorioErros);
  } else {
    console.log('\n🎉 Nenhuma página 404 ou download quebrado foi encontrado!');
  }

  // Falha o teste no final para notificar no dashboard de QA se houver falhas encontradas
  expect(relatorioErros, `O crawler encontrou ${relatorioErros.length} links quebrados/404.`).toHaveLength(0);
});