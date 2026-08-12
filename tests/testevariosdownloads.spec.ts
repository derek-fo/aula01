import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

test('Deve testar downloads em múltiplas páginas sem travar em links quebrados', async ({ page, request, context }) => {
  // Timeout global estendido para cobrir múltiplos links
  test.setTimeout(300000);

  const paginasParaTestar = [
    'https://transparenciahomolog.coinpel.com.br/publicacoes/publicacao/151/2025',
    'https://transparenciahomolog.coinpel.com.br/publicacoes/publicacao/380/2026'
    // Adicione outras URLs aqui
  ];

  const relatorioGeralErros: Array<{ pagina: string; arquivo: string; erro: string }> = [];

  for (let p = 0; p < paginasParaTestar.length; p++) {
    const urlPagina = paginasParaTestar[p];
    console.log(`\n========================================`);
    console.log(`📄 [Página ${p + 1}/${paginasParaTestar.length}] Acessando: ${urlPagina}`);
    console.log(`========================================`);

    try {
      await page.goto(urlPagina, { waitUntil: 'domcontentloaded' });
    } catch (err: any) {
      console.error(`❌ Erro ao carregar a página: ${urlPagina}`);
      relatorioGeralErros.push({
        pagina: urlPagina,
        arquivo: 'N/A',
        erro: `Falha ao abrir a página: ${err.message}`
      });
      continue;
    }

    // Ajusta o DOM para evitar abertura de visualizador nativo no Chromium
    await page.evaluate(() => {
      const links = document.querySelectorAll<HTMLAnchorElement>('a[href]');
      links.forEach(link => {
        link.removeAttribute('target');
        link.setAttribute('download', '');
      });
    });

    const linksDownload = page.locator('a[href$=".pdf"], a[href$=".zip"], a[href$=".docx"]');
    const totalArquivos = await linksDownload.count();
    console.log(`🔍 Encontrados ${totalArquivos} arquivo(s) nesta página.`);

    for (let i = 0; i < totalArquivos; i++) {
      const link = linksDownload.nth(i);
      const fileUrl = await link.getAttribute('href');
      const linkText = (await link.innerText()).trim() || `Arquivo ${i + 1}`;
      const linkInfo = fileUrl || linkText;

      try {
        await link.scrollIntoViewIfNeeded();

        // 1. CHECAGEM PRÉVIA DA URL (Impede o timeout travado):
        // Se houver uma URL no href, fazemos uma checagem leve via HTTP antes de tentar o download
        if (fileUrl) {
          // Resolve URLs relativas caso existam
          const fullUrl = new URL(fileUrl, page.url()).href;
          
          // Dispara uma requisição de teste rápida
          const checkResponse = await request.head(fullUrl).catch(() => null);
          
          if (checkResponse && checkResponse.status() >= 400) {
            throw new Error(`Link quebrado! O servidor respondeu com status HTTP ${checkResponse.status()}`);
          }
        }

        // 2. TENTA O DOWNLOAD VIA UI (Com timeout curto de 5s):
        const downloadPromise = page.waitForEvent('download', { timeout: 5000 });
        
        // Clica usando JavaScript puro para não prender a navegação do browser
        await link.evaluate((el: HTMLElement) => el.click());

        const download = await downloadPromise;
        const fileName = download.suggestedFilename();

        const savePath = path.join(__dirname, 'downloads', fileName);
        await download.saveAs(savePath);

        if (!fs.existsSync(savePath) || fs.statSync(savePath).size === 0) {
          throw new Error('O arquivo foi baixado, mas está vazio (0 bytes).');
        }

        console.log(`  ✅ [${i + 1}/${totalArquivos}] Baixado com sucesso: ${fileName}`);

      } catch (error: any) {
        // Se falhar (por status HTTP ruim ou timeout no download), o erro é capturado instantaneamente
        console.error(`  ❌ [${i + 1}/${totalArquivos}] FALHA: ${linkText} -> ${error.message}`);
        
        relatorioGeralErros.push({
          pagina: urlPagina,
          arquivo: linkInfo,
          erro: error.message
        });

        // Aborta requisições pendentes na página para deixar o navegador pronto para o próximo item
        await page.evaluate(() => window.stop()).catch(() => {});
      }
    }
  }

  // ==========================================
  // RELATÓRIO FINAL E ASSERTION
  // ==========================================
  console.log('\n========================================');
  console.log('📊 RESUMO DA EXECUÇÃO MULTI-PÁGINAS');
  console.log('========================================');

  if (relatorioGeralErros.length > 0) {
    console.log(`❌ Ocorreram ${relatorioGeralErros.length} falha(s) no total:\n`);
    console.table(relatorioGeralErros);
  } else {
    console.log('🎉 Todos os arquivos de todas as páginas foram testados e baixados com sucesso!');
  }

  expect(relatorioGeralErros, `Ocorreram falhas em ${relatorioGeralErros.length} arquivo(s). Veja a tabela acima.`).toHaveLength(0);
});