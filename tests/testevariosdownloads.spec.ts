import { test, expect } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";


test("Deve baixar TODOS os arquivos da página via UI", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto(
    "https://transparenciahomolog.coinpel.com.br/publicacoes/publicacao/380/2026",
  );

  const linksDownload = page.locator('a[href$=".pdf"], a[href$=".zip"], a[href$=".docx"]');
  const totalArquivos = await linksDownload.count();
  console.log(`Total de arquivos encontrados para download: ${totalArquivos}`);

  // Array para guardar os erros acumulados sem parar a execução
  const errosEncontrados: Array<{ indice: number; textoOuHref: string; erro: string }> = [];

  // 2. Loop de downloads resiliente
  for (let i = 0; i < totalArquivos; i++) {
    const link = linksDownload.nth(i);
    
    // Captura informações do link para o relatório (href ou texto)
    const linkInfo = (await link.getAttribute('href')) || (await link.innerText()) || `Item ${i + 1}`;

    try {
      await link.scrollIntoViewIfNeeded();

      // Define um timeout individual para cada download (ex: 10 segundos)
      const downloadPromise = page.waitForEvent('download', { timeout: 10000 });
      await link.click();

      const download = await downloadPromise;
      const fileName = download.suggestedFilename();

      const savePath = path.join(__dirname, 'downloads', fileName);
      await download.saveAs(savePath);

      // Validação rápida
      if (!fs.existsSync(savePath) || fs.statSync(savePath).size === 0) {
        throw new Error('O arquivo foi baixado mas está vazio ou não existe no disco.');
      }

      console.log(`✅ [${i + 1}/${totalArquivos}] Sucesso: ${fileName}`);

    } catch (error: any) {
      // Se der erro em um arquivo específico, CATCH captura o erro e NÃO para o loop
      console.error(`❌ [${i + 1}/${totalArquivos}] FALHA no link: ${linkInfo}`);
      
      errosEncontrados.push({
        indice: i + 1,
        textoOuHref: linkInfo,
        erro: error.message
      });
    }
  }

  // 3. Relatório Final
  console.log('\n--- RESUMO DA EXECUÇÃO ---');
  console.log(`Total testados: ${totalArquivos}`);
  console.log(`Sucessos: ${totalArquivos - errosEncontrados.length}`);
  console.log(`Falhas: ${errosEncontrados.length}`);

  if (errosEncontrados.length > 0) {
    console.log('\nDetalhes dos arquivos com erro:');
    console.table(errosEncontrados);
  }

  // 4. Faz o teste falhar no FINAL com um resumo se houver qualquer item com erro
  expect(errosEncontrados, `Houve erro em ${errosEncontrados.length} arquivo(s). Veja a tabela acima.`).toHaveLength(0);
});