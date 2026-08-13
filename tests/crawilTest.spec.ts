import { test, expect } from '@playwright/test';

test('Crawler: Mapear páginas 404 e downloads quebrados na Produção', async ({ page, request }) => {
  // Aumenta o timeout do teste (mantendo alto para garantir que varra o portal inteiro)
  test.setTimeout(3000000); 

  // ==========================================
  // 1. ATUALIZAÇÃO DO NOVO SITE (PRODUÇÃO)
  // ==========================================
  const urlInicial = 'https://transparencia.pelotas.com.br/';
  const dominioEstrito = 'transparencia.pelotas.com.br';

  const paginasVisitadas = new Set<string>();
  const filaParaVisitar: string[] = [urlInicial];

  const relatorioErros: Array<{ url: string; tipo: string; statusOuErro: string | number }> = [];
  const relatorioSucesso: Array<{ url: string; tipo: string; status: number }> = [];

  console.log(`Iniciando Crawler na Produção a partir de: ${urlInicial}\n`);

  // ==========================================
  // 2. BLOQUEIO DE RECURSOS (Para máxima velocidade)
  // ==========================================
  await page.route('**/*', (route) => {
    const tipo = route.request().resourceType();
    
    // ATENÇÃO: Se o site novo não extrair nenhum link e fechar rápido, 
    // significa que ele depende de JS. Nesse caso, remova a palavra 'script' abaixo!
    if (['image', 'stylesheet', 'font', 'media', 'script'].includes(tipo)) {
      route.abort(); // Cancela imagens, CSS, etc.
    } else {
      route.continue(); // Permite HTML e requisições
    }
  });

  // ==========================================
  // 3. LOOP DO CRAWLER
  // ==========================================
  while (filaParaVisitar.length > 0) {
    const urlAtual = filaParaVisitar.shift()!;

    if (paginasVisitadas.has(urlAtual)) continue;
    paginasVisitadas.add(urlAtual);

    console.log(`📁 [Processando ${paginasVisitadas.size} | Restante na Fila: ${filaParaVisitar.length}] URL: ${urlAtual}`);

    // Verifica se a URL é de um arquivo estático OU rota que força download (/print, /imprimir, /download)
    const eArquivo = urlAtual.match(/\.(pdf|xml|xls|xlsx|doc|docx|zip|csv|png|jpg)$/i) || 
                     urlAtual.includes('/print') || 
                     urlAtual.includes('/imprimir') || 
                     urlAtual.includes('/download');

    if (eArquivo) {
      try {
        // Checagem HTTP super rápida para arquivos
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
      try {
        // Acesso para páginas Web
        const response = await page.goto(urlAtual, { waitUntil: 'domcontentloaded', timeout: 12000 });
        const statusCode = response ? response.status() : 0;

        // Se a página for 404, 500 ou não responder:
        if (!response || statusCode >= 400) {
          console.error(`  ❌ PÁGINA COM ERRO (${statusCode}): ${urlAtual}`);
          relatorioErros.push({ url: urlAtual, tipo: 'Página Web (Erro HTTP)', statusOuErro: statusCode });
          continue; // Pula a extração de links se a página estiver quebrada
        }

        relatorioSucesso.push({ url: urlAtual, tipo: 'Página Web', status: statusCode });

        // Extrai apenas links internos para continuar o crawler
        const novosLinks = await page.evaluate((dominio) => {
          const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]'));
          
          return anchors
            .map(a => a.href)
            .filter(href => {
              // O DOMÍNIO AGORA É 'transparencia.pelotas.com.br'
              const eDoSubdominio = href.includes(dominio);
              const eValido = !href.startsWith('mailto:') && 
                               !href.startsWith('tel:') && 
                               !href.includes('#');

              return eDoSubdominio && eValido;
            });
        }, dominioEstrito);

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
  console.log('📊 RESUMO DO MAPEAMENTO (PRODUÇÃO)');
  console.log('========================================');
  console.log(`Total de URLs processadas: ${paginasVisitadas.size}`);
  console.log(`Sucessos: ${relatorioSucesso.length}`);
  console.log(`Erros (404 / Downloads falhos): ${relatorioErros.length}`);

  if (relatorioErros.length > 0) {
    console.log('\n❌ TABELA DE ERROS E ENTRADAS COM FALHA:');
    console.table(relatorioErros);
  } else {
    console.log('\n🎉 Nenhuma página 404 ou download quebrado foi encontrado na produção!');
  }

  expect(relatorioErros, `O crawler encontrou ${relatorioErros.length} links quebrados/404.`).toHaveLength(0);
});