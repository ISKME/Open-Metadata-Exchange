import { readFileSync, writeFileSync } from 'node:fs';

function insert(file, anchor, before, after = '') {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(anchor)) throw new Error(`${file} changed: "${anchor.trim()}" not found`);
  writeFileSync(file, before + text.replace(anchor, after + anchor));
}

insert(
  'src/app/app-routes.ts',
  "      { path: '**', pathMatch: 'full', component: ThemedPageNotFoundComponent",
  "import { OmePageComponent, omePath } from './ome-page/ome-page.component';\n",
  '      { matcher: omePath, component: OmePageComponent },\n',
);
insert(
  'src/app/app.menus.ts',
  '    StatisticsMenuProvider,\n  ],\n  [MenuID.ADMIN]',
  "import { OmeMenuProvider } from './shared/menu/providers/ome.menu';\n",
  '    OmeMenuProvider,\n',
);
insert('src/assets/i18n/en.json5', '  "401.help"', '', '  "menu.section.ome": "OME",\n');
