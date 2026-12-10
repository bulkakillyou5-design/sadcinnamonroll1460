import { useCallback, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Button, IconButton, TextField } from '@daisforge/ui';
import {
  IconAiOutline, IconApps, IconBell, IconBookmarkOutline, IconCalendar, IconChatOutline,
  IconChevronLeft, IconDisclosureDown, IconDisclosureLeft, IconDisclosureRight, IconDownload,
  IconDrag, IconFilterFunnelOutline, IconFullscreenOn, IconFunction, IconHelp, IconMenu,
  IconMessage, IconPlus, IconRefresh, IconRotateCcw, IconRotateCw, IconSearch, IconSettings,
  IconWaves,
} from '@daisforge/ui/icons';
import { surfaceSolidCard, textPrimary, textSecondary } from '@daisforge/ui/tokens';
import { Canvas, TableCanvas, type ColumnConfig, type ColumnGroupConfig } from '@daisforge/ui/components/TableCanvas';

export const meta = {
  title: 'Конструктор расчётов',
  description: 'Светлый табличный вариант конструктора расчётов: формулы, срезы, прогноз и план по годам.',
  category: 'Финансовое моделирование',
};

type CalcRowV2 = {
  id: string;
  name: string;
  slice?: string;
  members?: string[];
  source?: 'formula' | 'system';
  system?: string;
  values: (string | null)[];
  marker?: number | '';
};

const years = ['2026', '2027', '2028', '2029'];
const selectedTint = '#edf4ff';
const valueColumnStart = 4;

const dataRows: CalcRowV2[] = [
  { id: 'adr', name: 'ADR', source: 'system', system: 'ФинСтрой', values: ['16,00%', '14,50%', '13,00%', null] },
  { id: 'cpi-prev', name: 'CPI прошлый год', source: 'formula', values: ['0,00%', '16,00%', '15,50%', null] },
  { id: 'cpi-log', name: 'Логарифм инфляции', source: 'formula', values: ['0', '0,14842005', '0,1355404637', null] },
  { id: 'cpi-index', name: 'Индекс CPI', source: 'formula', values: ['1', '1,16', '1,145', null] },
  {
    id: 'rate', name: 'Средняя ставка на номер', slice: 'Тип номера', members: ['Luxe', 'Deluxe'],
    values: [null, null, null, null],
  },
];

const emptyRows: CalcRowV2[] = Array.from({ length: 24 }, (_, index) => ({
  id: `empty-${index + 1}`,
  name: '',
  values: [null, null, null, null],
}));

const allRows: CalcRowV2[] = [
  ...dataRows.map((row, index) => ({ ...row, marker: index + 1 })),
  ...emptyRows.map((row, index) => ({ ...row, marker: dataRows.length + index + 1 })),
];

const initialModels = ['Модель 4-928', 'Модель 4-927', 'Модель 4-926'];

const cellPadding = { left: 8, right: 8, top: 5, bottom: 5 };

function parseNumber(raw: string | null): number {
  if (!raw) return 0;
  const normalized = raw.replace('%', '').replace(/\s/g, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatSum(value: number): string {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 10 }).format(value);
}

function valueCell(value: string | null) {
  if (!value) return '';
  return (
    <Canvas.Container direction="row" justifyContent="flex-end" alignItems="center" padding={cellPadding}>
      <Canvas.Text>{value}</Canvas.Text>
    </Canvas.Container>
  );
}

function nameCell(row: CalcRowV2) {
  if (!row.name) return '';
  return (
    <Canvas.Container direction="row" alignItems="center" padding={cellPadding}>
      <Canvas.Text font="600 12px SB Sans Text">{row.name}</Canvas.Text>
    </Canvas.Container>
  );
}

function sliceCell(
  row: CalcRowV2,
  sliceExpanded: boolean,
  toggleSlice: () => void,
  onPickMember: (member: string) => void,
) {
  if (!row.slice) return '';
  return (
    <Canvas.Container direction="column" alignItems="flex-start" gap={2} padding={cellPadding}>
      <Canvas.Link href="#" onClick={(event) => { event.preventDefault(); toggleSlice(); }}>
        {sliceExpanded ? '▾' : '▸'} {row.slice}
      </Canvas.Link>
      {sliceExpanded && row.members?.map(member => (
        <Canvas.Link key={member} href="#" onClick={(event) => { event.preventDefault(); onPickMember(member); }}>
          {member}
        </Canvas.Link>
      ))}
    </Canvas.Container>
  );
}

function formulaCell(
  row: CalcRowV2,
  onOpenFormula: () => void,
  onOpenSource: () => void,
) {
  if (row.source === 'system') {
    return (
      <Canvas.Container direction="row" alignItems="center" padding={cellPadding}>
        <Canvas.Badge view="positive" text={row.system ?? ''} />
      </Canvas.Container>
    );
  }
  if (row.source === 'formula') {
    return (
      <Canvas.Container direction="row" alignItems="center" padding={cellPadding}>
        <Canvas.Link href="#" onClick={(event) => { event.preventDefault(); onOpenFormula(); }}>ƒₓ Формула</Canvas.Link>
      </Canvas.Container>
    );
  }
  if (row.id === 'rate') {
    return (
      <Canvas.Container direction="row" alignItems="center" gap={6} padding={cellPadding}>
        <Canvas.Link href="#" onClick={(event) => { event.preventDefault(); onOpenFormula(); }}>+ Формула</Canvas.Link>
        <Canvas.Link href="#" onClick={(event) => { event.preventDefault(); onOpenSource(); }}>+ Источник</Canvas.Link>
      </Canvas.Container>
    );
  }
  return '';
}

function rowTint(row: CalcRowV2) {
  return row.id === 'rate' ? { bgCell: selectedTint } : undefined;
}

export default function Prototype() {
  const [query, setQuery] = useState('');
  const [modelQuery, setModelQuery] = useState('');
  const [models, setModels] = useState(initialModels);
  const [selectedModel, setSelectedModel] = useState(initialModels[0]);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [sliceExpanded, setSliceExpanded] = useState(true);
  const [status, setStatus] = useState('Сохранено сегодня в 12:41 · автосохранение включено');
  const [formulaValue, setFormulaValue] = useState('=');
  const [selectedCount, setSelectedCount] = useState(0);
  const [sum, setSum] = useState(0);
  const editorRef = useRef<HTMLDivElement>(null);

  const toggleSlice = useCallback(() => setSliceExpanded(value => !value), []);

  const openFormula = useCallback(() => {
    setStatus('Редактор формулы: «Средняя ставка на номер»');
  }, []);

  const openSource = useCallback(() => {
    setStatus('Выбор источника данных для «Средняя ставка на номер»');
  }, []);

  const pickMember = useCallback((member: string) => {
    setStatus('Срез «Тип номера»: ' + member);
  }, []);

  const needle = query.trim().toLocaleLowerCase('ru');
  const haystack = useCallback((row: CalcRowV2) => [
    row.name, row.slice ?? '', row.system ?? '', row.members ? row.members.join(' ') : '', ...row.values,
  ].join(' ').toLocaleLowerCase('ru'), []);

  const visibleRows = useMemo(() => {
    if (!needle) return allRows;
    return allRows.filter(row => haystack(row).includes(needle));
  }, [needle, haystack]);

  const yearLeaf = useCallback((year: string, index: number): ColumnConfig<CalcRowV2> => ({
    key: `y-${year}`,
    name: year,
    width: 120,
    contentAlign: 'right' as const,
    renderCell: ({ row }) => valueCell(row.values[index]),
    themeOverride: ({ row }) => rowTint(row),
  }), []);

  const columns = useMemo<Array<ColumnConfig<CalcRowV2> | ColumnGroupConfig<CalcRowV2>>>(() => ([
    {
      key: 'name', name: 'Показатель', width: 240,
      renderCell: ({ row }) => nameCell(row),
      themeOverride: ({ row }) => rowTint(row),
    },
    {
      key: 'slice', name: 'Аналитический срез', width: 190,
      renderCell: ({ row }) => sliceCell(row, sliceExpanded, toggleSlice, pickMember),
      themeOverride: ({ row }) => rowTint(row),
    },
    {
      key: 'formula', name: 'Формула', width: 230,
      renderCell: ({ row }) => formulaCell(row, openFormula, openSource),
      themeOverride: ({ row }) => rowTint(row),
    },
    {
      key: 'years', name: 'Год',
      children: [
        { key: 'g-prog', name: 'Прогноз', children: years.slice(0, 2).map((year, index) => yearLeaf(year, index)) },
        { key: 'g-plan', name: 'План', children: years.slice(2).map((year, index) => yearLeaf(year, index + 2)) },
      ],
    },
  ]), [sliceExpanded, toggleSlice, pickMember, openFormula, openSource, yearLeaf]);

  const exportCsv = useCallback(() => {
    const header = ['Показатель', 'Аналитический срез', 'Формула', ...years];
    const lines = [header.join(';')];
    for (const row of dataRows) {
      const formula = row.source === 'system' ? row.system ?? '' : row.source === 'formula' ? 'ƒₓ Формула' : '';
      lines.push([row.name, row.slice ?? '', formula, ...row.values.map(value => value ?? '')].join(';'));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = selectedModel + '.csv';
    link.click();
    URL.revokeObjectURL(link.href);
    setStatus('Файл ' + selectedModel + '.csv сформирован');
  }, [selectedModel]);

  const addModel = useCallback(() => {
    const next = 'Модель 4-' + String(929 + models.length - 3);
    setModels(prev => [...prev, next]);
    setSelectedModel(next);
    setStatus('Добавлена ' + next);
  }, [models.length]);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await editorRef.current?.requestFullscreen();
  }, []);

  const onCellClicked = useCallback((cell: readonly [number, number], info: { row: CalcRowV2 }) => {
    const row = info.row;
    const column = Array.isArray(cell) ? cell[0] : -1;
    const yearIndex = column - valueColumnStart;
    if (yearIndex >= 0 && yearIndex < years.length) {
      const raw = row.values[yearIndex];
      setSelectedCount(raw ? 1 : 0);
      setSum(parseNumber(raw));
      setFormulaValue(raw ? '= ' + raw : '=');
      setStatus('Ячейка: ' + row.name + ' · ' + years[yearIndex]);
      return;
    }
    setSelectedCount(0);
    setSum(0);
    setFormulaValue('=');
    if (row.name) setStatus('Выбрано: ' + row.name);
  }, []);

  const publishModel = useCallback(() => {
    setStatus('Модель «' + selectedModel + '» отправлена на публикацию');
  }, [selectedModel]);

  const modelNeedle = modelQuery.trim().toLocaleLowerCase('ru');
  const visibleModels = models.filter(model => model.toLocaleLowerCase('ru').includes(modelNeedle));

  return (
    <SheetPage>
      <header className="sheet-bar-top">
        <div className="sheet-brand">
          <span className="sheet-mark" aria-hidden />
          <strong>FinAI</strong>
          <IconButton size="s" view="clear" aria-label="Приложения" className="sheet-bar-icon"><IconApps size="s" /></IconButton>
        </div>
        <nav className="sheet-menu" aria-label="Разделы платформы">
          <span className="sheet-menu-mark"><IconWaves size="s" /></span>
          <span>База знаний</span>
          <span>Мои задачи</span>
          <IconButton size="s" view="clear" aria-label="Календарь" className="sheet-bar-icon"><IconCalendar size="s" /></IconButton>
        </nav>
        <div className="sheet-profile">
          <Button size="s" view="secondary" contentLeft={<IconAiOutline size="s" />} className="sheet-chat-pill">AI-чат</Button>
          <IconButton size="s" view="clear" aria-label="Чат" className="sheet-bar-icon"><IconMessage size="s" /></IconButton>
          <IconButton size="s" view="clear" aria-label="Обратная связь" className="sheet-bar-icon"><IconChatOutline size="s" /></IconButton>
          <IconButton size="s" view="clear" aria-label="Справка" className="sheet-bar-icon"><IconHelp size="s" /></IconButton>
          <IconButton size="s" view="clear" aria-label="Уведомления" className="sheet-bar-icon sheet-bell"><IconBell size="s" /><i /></IconButton>
          <span className="sheet-avatar" aria-hidden>КК</span>
        </div>
      </header>
      <div className="sheet-title">
        <div className="sheet-heading">
          <button type="button" className="sheet-back" aria-label="Назад" onClick={() => setStatus('Возврат к списку моделей')}>
            <IconChevronLeft size="s" />
          </button>
          <h1>Конструктор расчётов</h1>
        </div>
        <div className="sheet-actions">
          <Button size="s" view="secondary" onClick={() => setStatus('Период: прогноз 2026–2027 · план 2028–2029')}>Настроить период</Button>
          <Button size="s" view="secondary" contentRight={<IconDisclosureDown size="s" />} onClick={addModel}>Добавить</Button>
          <Button size="s" view="secondary" onClick={() => setStatus(selectedModel + ': расчёт выполнен, прогноз обновлён')}>Рассчитать модель</Button>
        </div>
      </div>
      <div className="sheet-layout" data-collapsed={panelCollapsed}>
        <aside className="sheet-card model-panel" data-collapsed={panelCollapsed}>
          {panelCollapsed ? (
            <IconButton size="s" view="clear" aria-label="Развернуть панель моделей" onClick={() => setPanelCollapsed(false)}>
              <IconDisclosureRight />
            </IconButton>
          ) : (
            <>
              <div className="model-heading">
                <h2>Навигация по моделям</h2>
                <IconButton size="s" view="clear" aria-label="Свернуть панель моделей" onClick={() => setPanelCollapsed(true)}>
                  <IconDisclosureLeft />
                </IconButton>
              </div>
              <div className="model-search">
                <TextField
                  size="s"
                  aria-label="Поиск моделей"
                  placeholder="Поиск"
                  value={modelQuery}
                  contentLeft={<IconSearch size="s" />}
                  onChange={event => setModelQuery(event.target.value)}
                />
                <IconButton size="s" view="clear" aria-label="Добавить модель" className="model-add" onClick={addModel}>
                  <IconPlus size="s" />
                </IconButton>
              </div>
              <div className="model-list" role="listbox" aria-label="Модели">
                {visibleModels.map(model => (
                  <button
                    key={model}
                    type="button"
                    className="model-option"
                    aria-pressed={model === selectedModel}
                    onClick={() => { setSelectedModel(model); setStatus('Открыта ' + model); }}
                  >
                    <strong>{model}</strong>
                    <small>Расчёт показателей</small>
                  </button>
                ))}
                {visibleModels.length === 0 && <span className="model-empty">Ничего не найдено</span>}
              </div>
            </>
          )}
        </aside>
        <section className="sheet-card sheet-editor" ref={editorRef}>
          <div className="grid-tools">
            <div className="grid-search">
              <TextField
                size="xs"
                aria-label="Поиск по показателям"
                placeholder="Поиск"
                value={query}
                contentLeft={<IconSearch size="xs" />}
                onChange={event => setQuery(event.target.value)}
              />
            </div>
            <div className="grid-actions">
              <Button size="xs" view="secondary" contentLeft={<IconDownload size="xs" />} onClick={exportCsv}>Выгрузить</Button>
              <IconButton size="xs" view="clear" aria-label="Дополнительные действия"><IconDisclosureDown size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="Обновить" onClick={() => setStatus('Данные обновлены')}><IconRefresh size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="Отменить" onClick={() => setStatus('Действие отменено')}><IconRotateCcw size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="Повторить" onClick={() => setStatus('Действие повторено')}><IconRotateCw size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="Фильтры" aria-pressed={false} onClick={() => setStatus('Фильтры по столбцам доступны в заголовке')}><IconFilterFunnelOutline size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="Строки" onClick={() => setStatus('Настройки отображения строк')}><IconMenu size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="Полноэкранный режим" onClick={() => void toggleFullscreen()}><IconFullscreenOn size="xs" /></IconButton>
              <span className="grid-tools-spacer" />
              <IconButton size="xs" view="clear" aria-label="Настройки таблицы" onClick={() => setStatus('Настройки таблицы')}><IconSettings size="xs" /></IconButton>
              <IconButton size="xs" view="clear" aria-label="В избранное" onClick={() => setStatus('Таблица добавлена в избранное')}><IconBookmarkOutline size="xs" /></IconButton>
            </div>
          </div>
          <div className="sheet-letters" aria-hidden>
            <i style={{ width: 44 }} />
            <i style={{ width: 240 }}>A</i>
            <i style={{ width: 190 }}>B</i>
            <i style={{ width: 230 }}>C</i>
            <i style={{ width: 120 }}>D</i>
            <i style={{ width: 120 }}>E</i>
            <i style={{ width: 120 }}>F</i>
            <i style={{ width: 120 }}>G</i>
          </div>
          <TableCanvas
            rows={visibleRows}
            columnConfig={columns}
            tableConfig={{
              containerStyle: { height: 'var(--sheet-grid-height)' },
              controlBlock: { show: false },
              rowHeight: 'auto',
              maxAutoRowHeight: 84,
              appearance: { variant: 'default', zebra: false },
              borders: { vertical: true, horizontal: true },
              resizableColumn: true,
              stickyColumns: pinned ? ['name'] : [],
              highlightActiveType: 'row',
              rowMarkers: { getRowMarker: ({ row }) => (row.marker === undefined ? '' : row.marker) },
              onCellClicked,
            }}
          />
          <div className="sheet-status">
            <span role="status">{status}</span>
            <a
              className="sheet-log"
              href="#"
              onClick={(event) => { event.preventDefault(); setStatus('Журнал ошибок открыт: критичных ошибок нет'); }}
            >
              Журнал ошибок
            </a>
            <span className="sheet-metric">Выбрано: [{selectedCount}]</span>
            <span className="sheet-metric">Сумма: [{formatSum(sum)}]</span>
          </div>
          <div className="sheet-formula">
            <span className="sheet-fx" aria-hidden><IconFunction size="xs" /> =</span>
            <div className="sheet-formula-value">{formulaValue}</div>
          </div>
          <div className="sheet-sheetbar">
            <button type="button" className="sheet-tab" aria-pressed="true" onClick={() => setStatus('Активен лист «Лист 1»')}>Лист 1</button>
            <IconButton size="xs" view="clear" aria-label="Добавить лист" onClick={() => setStatus('Новый лист пока недоступен в прототипе')}><IconPlus size="xs" /></IconButton>
            <IconButton size="xs" view="clear" aria-label="Переставить листы"><IconDrag size="xs" /></IconButton>
            <span className="sheet-sheetbar-spacer" />
            <Button size="s" view="accent" onClick={publishModel}>Опубликовать модель</Button>
          </div>
        </section>
      </div>
    </SheetPage>
  );
}

const SheetPage = styled.main`
  color: ${textPrimary};
  background: #f4f6fb;
  min-height: 100vh;
  font-family: 'SB Sans Text', sans-serif;
  --sheet-grid-height: max(380px, calc(100vh - 388px));

  .sheet-bar-top {
    min-height: 56px;
    padding: 0 22px;
    background: white;
    border-bottom: 1px solid #e6eaf3;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }
  .sheet-brand, .sheet-menu, .sheet-profile {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .sheet-brand { gap: 12px; font-size: 17px; font-weight: 600; }
  .sheet-mark {
    height: 30px;
    width: 30px;
    border-radius: 9px;
    background:
      linear-gradient(#2f7bf6, #2f7bf6) 0 0 / 13px 13px no-repeat,
      linear-gradient(#43b97f, #43b97f) 17px 0 / 13px 13px no-repeat,
      linear-gradient(#f5a623, #f5a623) 0 17px / 13px 13px no-repeat,
      linear-gradient(#8a5cf6, #8a5cf6) 17px 17px / 13px 13px no-repeat;
  }
  .sheet-menu span { color: #3c4356; font-size: 13px; cursor: pointer; }
  .sheet-menu span:hover { color: #17203a; }
  .sheet-menu-mark {
    display: grid;
    place-items: center;
    height: 30px;
    width: 30px;
    border-radius: 9px;
    color: #2f7bf6;
    background: #e9f1fe;
  }
  .sheet-bar-icon { color: #5a6478; }
  .sheet-chat-pill {
    color: #2563c9;
    background: #e9f1fe;
    border-color: #cfe0fa;
  }
  .sheet-bell { position: relative; }
  .sheet-bell i {
    position: absolute;
    top: 6px;
    right: 7px;
    height: 7px;
    width: 7px;
    border-radius: 50%;
    background: #ff5b69;
  }
  .sheet-avatar {
    display: grid;
    place-items: center;
    height: 32px;
    width: 32px;
    border-radius: 50%;
    font-size: 12px;
    font-weight: 600;
    color: #2456b3;
    background: #dbeafe;
  }
  .sheet-title {
    padding: 16px 26px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .sheet-heading { display: flex; align-items: center; gap: 12px; }
  .sheet-back {
    display: grid;
    place-items: center;
    height: 34px;
    width: 34px;
    border-radius: 50%;
    border: 1px solid #d7deeb;
    background: white;
    color: #3c4356;
    cursor: pointer;
  }
  .sheet-title h1 {
    margin: 0;
    color: #17203a;
    font-family: 'SB Sans Display', sans-serif;
    font-size: clamp(22px, 1.8vw, 30px);
    font-weight: 600;
    line-height: 1.15;
  }
  .sheet-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .sheet-layout {
    display: grid;
    grid-template-columns: clamp(222px, 19vw, 320px) minmax(0, 1fr);
    gap: 16px;
    padding: 0 26px 22px;
    align-items: start;
  }
  .sheet-layout[data-collapsed='true'] { grid-template-columns: 52px minmax(0, 1fr); }
  .sheet-card {
    min-width: 0;
    background: ${surfaceSolidCard};
    border: 1px solid #e3e8f2;
    border-radius: 14px;
    box-shadow: 0 4px 16px #25335a08;
  }
  .model-panel { padding: 16px 12px; }
  .model-panel[data-collapsed='true'] { padding: 10px 4px; }
  .model-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-left: 3px; margin-bottom: 10px; }
  .model-heading h2 {
    margin: 0;
    font-family: 'SB Sans Display', sans-serif;
    font-size: 18px;
    font-weight: 600;
    line-height: 1.15;
  }
  .model-search { display: flex; align-items: center; gap: 6px; }
  .model-search > :first-child { flex: 1; min-width: 0; }
  .model-add {
    height: 36px;
    width: 36px;
    color: white !important;
    background: #23283b;
    border-radius: 10px;
  }
  .model-add:hover { background: #313752; }
  .model-list { display: grid; gap: 6px; margin-top: 14px; }
  .model-option {
    width: 100%;
    background: transparent;
    color: ${textPrimary};
    border: 1px solid transparent;
    border-radius: 10px;
    padding: 10px 12px;
    text-align: left;
    cursor: pointer;
    font-family: inherit;
  }
  .model-option:hover { background: #f1f5fd; }
  .model-option[aria-pressed='true'] {
    color: #17203a;
    background: #e9f1fe;
    border-color: #cfe0fa;
    box-shadow: inset 3px 0 #2f7bf6;
  }
  .model-option strong { display: block; font-size: 14px; font-weight: 600; }
  .model-option small, .model-empty { color: ${textSecondary}; font-size: 12px; margin-top: 2px; }
  .sheet-editor { padding: 0; overflow: hidden; }
  .sheet-editor:fullscreen { background: ${surfaceSolidCard}; --sheet-grid-height: calc(100vh - 208px); }
  .grid-tools {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 8px 10px;
    border-bottom: 1px solid #eceff6;
  }
  .grid-search { flex: 1; min-width: 150px; max-width: 240px; }
  .grid-actions { display: flex; align-items: center; gap: 2px; }
  .grid-tools-spacer { flex: 1; min-width: 12px; }
  .sheet-letters {
    display: flex;
    width: fit-content;
    max-width: 100%;
    border-bottom: 1px solid #d9e2f0;
    background: #eef4fd;
  }
  .sheet-letters i {
    display: grid;
    place-items: center;
    height: 22px;
    flex: none;
    border-right: 1px solid #dde5f1;
    color: #5a6478;
    font-size: 11px;
    font-style: normal;
  }
  .sheet-status {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    min-height: 32px;
    padding: 4px 12px 0;
    color: #5a6478;
    font-size: 12px;
  }
  .sheet-log { color: #2f7bf6; }
  .sheet-metric { margin-left: auto; white-space: nowrap; }
  .sheet-metric + .sheet-metric { margin-left: 0; }
  .sheet-formula {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 34px;
    margin: 6px 10px 0;
    padding: 0 10px;
    border: 1px solid #e3e8f2;
    border-radius: 8px;
    background: #fbfcfe;
    font-size: 12px;
  }
  .sheet-fx { display: inline-flex; align-items: center; gap: 4px; color: #2f7bf6; font-weight: 600; }
  .sheet-formula-value { color: #17203a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sheet-sheetbar {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    padding: 4px 10px;
    border-top: 1px solid #eceff6;
  }
  .sheet-tab {
    height: 30px;
    padding: 0 14px;
    border: 1px solid #cfe0fa;
    border-radius: 8px;
    background: #e9f1fe;
    color: #2456b3;
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
  }
  .sheet-sheetbar-spacer { flex: 1; }
  @media (max-width: 860px) {
    .sheet-layout, .sheet-layout[data-collapsed='true'] { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .model-panel[data-collapsed='true'] { padding: 4px 12px; }
  }
`;
