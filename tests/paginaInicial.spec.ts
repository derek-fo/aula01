import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

test('Deve baixar o Edital a partir da página', async ({ page }) => {
  await page.goto('https://transparenciahomolog.coinpel.com.br/publicacoes/publicacao/345/2024');

  const link = page.locator('a[title*="01-Edital"]');

  // Remove o target="_blank" para impedir a abertura de nova aba no Chromium
  await link.evaluate(el => el.removeAttribute('target'));

  // Agora o waitForEvent na page vai funcionar em 100% dos navegadores
  const downloadPromise = page.waitForEvent('download');
  await link.click();

  const download = await downloadPromise;
  console.log('Arquivo baixado:', download.suggestedFilename());
});