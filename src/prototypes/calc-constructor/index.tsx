import { useCallback, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { Button, IconButton, TextField } from '@daisforge/ui';
import {
  IconApps, IconBell, IconCalendar, IconDisclosureDown, IconDisclosureLeft, IconDisclosureRight,
  IconDownload, IconFullscreenOn, IconHelp, IconMessage, IconPlus, IconSearch,
} from '@daisforge/ui/icons';
import { surfaceSolidCard, textPrimary, textSecondary } from '@daisforge/ui/tokens';
import { Canvas, TableCanvas, type ColumnConfig, type ColumnGroupConfig } from '@daisforge/ui/components/TableCanvas';

export const meta = {
  title: 'Конструктор расчётов',
  description: 'Навигация по моделям расчёта и канвасная таблица показателей с формулами, прогнозом и планом по годам.',
  category: 'Финансовое моделирование',
};

type CalcRow = {
  id: string;
  name: string;
  slice?: string;
  source?: 'formula' | 'cube' | 'balance';
  moreLink?: boolean;
  collapse?: boolean;
  indent?: boolean;
  marker?: string | number;
  values: (string | null)[];
  greens?: number[];
  children?: CalcRow[];
};

const years = ['2026', '2027', '2028', '2029'];
const greenCell = '#e4f3e8';

const baseRows: CalcRow[] = [
  { id: 'adr', name: 'ADR', source: 'formula', values: [null, '16,00%', '14,50%', '13,00%'], greens: [1, 2] },
  { id: 'cpi-prev', name: 'CPI прошлый год', source: 'formula', values: [null, '0,00%', '16,00%', '15,50%'] },
  { id: 'cpi-log', name: 'Логарифм инфляции', source: 'formula', values: [null, '0', '0,14842005', '0,1355404637'] },
  { id: 'cpi-index', name: 'Индекс CPI', source: 'cube', moreLink: true, values: ['1', '1,16', '1,145', null] },
  {
    id: 'room-rate', name: 'Средняя ставка на номер', slice: 'Тип номера', source: 'cube',
    values: ['17,4', '29,4', '35,6', null],
    children: [
      { id: 'room-luxe', name: 'Luxe', indent: true, source: 'balance', values: ['8,7', '14,7', '19,3', null] },
      { id: 'room-deluxe', name: 'Deluxe', indent: true, source: 'cube', values: ['8,7', '14,7', '19,3', null] },
      { id: 'collapse-room-type', name: '', values: [null, null, null, null], collapse: true },
    ],
  },
];

const emptyRows: CalcRow[] = Array.from({ length: 23 }, (_, index) => ({
  id: `empty-${index + 1}`,
  name: '',
  values: [null, null, null, null],
}));

const initialModels = ['Модель 4-928', 'Модель 4-927', 'Модель 4-926'];

const cellPadding = { left: 8, right: 8, top: 5, bottom: 5 };

function sourceLabel(source: CalcRow['source']): string {
  if (source === 'formula') return 'fx Формула';
  if (source === 'balance') return 'Балансовые показатели и маржинальность';
  return 'Oper. куб 2029-2030';
}

function valueCell(value: string | null) {
  if (!value) return '';
  return (
    <Canvas.Container direction="row" justifyContent="flex-end" alignItems="center" padding={cellPadding}>
      <Canvas.Text>{value}</Canvas.Text>
    </Canvas.Container>
  );
}

function nameCell(row: CalcRow) {
  if (!row.name) return '';
  return (
    <Canvas.Container
      direction="row"
      alignItems="center"
      padding={{ left: row.indent ? 30 : 8, right: 8, top: 5, bottom: 5 }}
    >
      <Canvas.Text font={row.indent ? '12px SB Sans Text' : '600 12px SB Sans Text'}>{row.name}</Canvas.Text>
    </Canvas.Container>
  );
}

function sourceCell(row: CalcRow, expanded: boolean, onToggleCollapse: () => void) {
  if (row.collapse) {
    return (
      <Canvas.Container direction="row" alignItems="center" padding={cellPadding}>
        <Canvas.Link href="#" onClick={(event) => { event.preventDefault(); onToggleCollapse(); }}>Свернуть</Canvas.Link>
      </Canvas.Container>
    );
  }
  if (!row.source) return '';
  const badge = <Canvas.Badge view="positive" text={sourceLabel(row.source)} />;
  if (!row.moreLink && (expanded || !row.children)) {
    return <Canvas.Container direction="row" alignItems="center" padding={cellPadding}>{badge}</Canvas.Container>;
  }
  return (
    <Canvas.Container direction="column" alignItems="flex-start" gap={2} padding={cellPadding}>
      {badge}
      {row.moreLink && <Canvas.Link href="#" onClick={(event) => event.preventDefault()}>Еще 5</Canvas.Link>}
      {row.children && !expanded && (
        <Canvas.Link href="#" onClick={(event) => { event.preventDefault(); onToggleCollapse(); }}>Развернуть</Canvas.Link>
      )}
    </Canvas.Container>
  );
}

export default function Prototype() {
  const [query, setQuery] = useState('');
  const [modelQuery, setModelQuery] = useState('');
  const [models, setModels] = useState(initialModels);
  const [selectedModel, setSelectedModel] = useState(initialModels[0]);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [roomExpanded, setRoomExpanded] = useState(true);
  const [status, setStatus] = useState('Прогноз 2026–2028 · План 2029');
  const editorRef = useRef<HTMLDivElement>(null);

  const toggleRoomCollapse = useCallback(() => setRoomExpanded(value => !value), []);

  const needle = query.trim().toLocaleLowerCase('ru');
  const haystack = useCallback((row: CalcRow) => [row.name, row.slice ?? '', row.source ? sourceLabel(row.source) : '', ...row.values]
    .join(' ')
    .toLocaleLowerCase('ru'), []);
  const visibleRows = useMemo(() => {
    const content: CalcRow[] = [];
    let marker = 1;
    for (const row of baseRows) {
      const withMarker = row;
      if (!row.indent && !row.collapse) {
        withMarker.marker = marker;
        marker += 1;
      } else {
        withMarker.marker = '';
      }
      content.push(withMarker);
      if (row.id === 'room-rate' && roomExpanded && row.children) {
        for (const child of row.children) {
          child.marker = '';
          content.push(child);
        }
      }
    }
    for (const row of emptyRows) {
      row.marker = marker;
      marker += 1;
    }
    if (!needle) return [...content, ...emptyRows];
    const result: CalcRow[] = [];
    for (const row of content) {
      if (haystack(row).includes(needle)) result.push(row);
    }
    return result;
  }, [roomExpanded, needle, haystack]);

  const columns = useMemo<Array<ColumnConfig<CalcRow> | ColumnGroupConfig<CalcRow>>>(() => ([
    { key: 'name', name: 'Показатель', width: 250, renderCell: ({ row }) => nameCell(row) },
    { key: 'slice', name: 'Аналитический срез', width: 200 },
    {
      key: 'source', name: 'Тип данных', width: 220,
      renderCell: ({ row }) => sourceCell(row, roomExpanded, toggleRoomCollapse),
    },
    {
      key: 'years', name: 'Год',
      children: years.map((year, index) => ({
        key: `y-${year}`,
        name: year,
        width: 140,
        contentAlign: 'right' as const,
        renderCell: ({ row }) => valueCell(row.values[index]),
        themeOverride: ({ row }) => (row.greens?.includes(index) ? { bgCell: greenCell } : undefined),
      })),
    },
  ]), [roomExpanded, toggleRoomCollapse]);

  const exportCsv = useCallback(() => {
    const header = ['Показатель', 'Аналитический срез', 'Тип данных', ...years];
    const lines = [header.join(';')];
    const walk = (list: CalcRow[]) => {
      for (const row of list) {
        if (row.collapse || row.name === '') continue;
        lines.push([row.name, row.slice ?? '', row.source ? sourceLabel(row.source) : '', ...row.values.map(value => value ?? '')].join(';'));
        if (row.children) walk(row.children);
      }
    };
    walk(baseRows);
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

  const modelNeedle = modelQuery.trim().toLocaleLowerCase('ru');
  const visibleModels = models.filter(model => model.toLocaleLowerCase('ru').includes(modelNeedle));

  return (
    <CalcPage>
      <header className="calc-bar">
        <div className="calc-brand">
          <span className="calc-mark"><IconApps size="s" /></span>
          <strong>FinAI</strong>
        </div>
        <nav className="calc-menu" aria-label="Разделы платформы">
          <span>База знаний</span>
          <span>Мои задачи</span>
          <IconButton size="s" view="clear" aria-label="Календарь" className="calc-bar-icon"><IconCalendar size="s" /></IconButton>
        </nav>
        <div className="calc-profile">
          <Button size="s" view="accent">AI-chat</Button>
          <IconButton size="s" view="clear" aria-label="Чат" className="calc-bar-icon"><IconMessage size="s" /></IconButton>
          <IconButton size="s" view="clear" aria-label="Справка" className="calc-bar-icon"><IconHelp size="s" /></IconButton>
          <IconButton size="s" view="clear" aria-label="Уведомления" className="calc-bar-icon calc-bell"><IconBell size="s" /><i /></IconButton>
          <span className="calc-avatar" aria-hidden>КК</span>
        </div>
      </header>
      <div className="calc-title">
        <h1>Конструктор расчётов</h1>
        <div className="calc-actions">
          <Button size="s" view="secondary" onClick={() => setStatus('Период: прогноз 2026–2028 · План 2029')}>Настроить период</Button>
          <Button size="s" view="secondary" contentRight={<IconDisclosureDown size="s" />} onClick={addModel}>Добавить</Button>
          <Button size="s" view="accent" onClick={() => setStatus(selectedModel + ': расчёт выполнен, прогноз обновлён')}>Рассчитать модель</Button>
        </div>
      </div>
      <div className="calc-layout" data-collapsed={panelCollapsed}>
        <aside className="calc-card model-panel" data-collapsed={panelCollapsed}>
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
                <IconButton size="s" view="secondary" aria-label="Добавить модель" onClick={addModel}><IconPlus size="s" /></IconButton>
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
        <section className="calc-card calc-editor" ref={editorRef}>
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
              <IconButton
                size="xs"
                view={pinned ? 'secondary' : 'clear'}
                aria-label="Закрепить столбец показателей"
                aria-pressed={pinned}
                onClick={() => setPinned(value => !value)}
              >
                <IconDisclosureRight size="xs" style={{ transform: pinned ? 'none' : 'rotate(90deg)' }} />
              </IconButton>
              <IconButton size="xs" view="clear" aria-label="Полноэкранный режим" onClick={() => void toggleFullscreen()}>
                <IconFullscreenOn size="xs" />
              </IconButton>
            </div>
          </div>
          <TableCanvas
            rows={visibleRows}
            columnConfig={columns}
            tableConfig={{
              containerStyle: { height: 'var(--calc-grid-height)' },
              controlBlock: { show: false },
              rowHeight: 'auto',
              maxAutoRowHeight: 44,
              appearance: { variant: 'default', zebra: false },
              borders: { vertical: true, horizontal: true },
              resizableColumn: true,
              stickyColumns: pinned ? ['name'] : [],
              highlightActiveType: 'row',
              rowMarkers: { getRowMarker: ({ row }) => (row.marker === undefined ? "" : row.marker) },
              onCellClicked: (_cell, { row }) => {
                if (row.name) setStatus('Выбрано: ' + row.name);
              },
            }}
          />
          <div className="calc-status">
            <span role="status">{status}</span>
            <span className="calc-count">Показано строк: {visibleRows.length}</span>
          </div>
        </section>
      </div>
    </CalcPage>
  );
}

const CalcPage = styled.main`
  color: ${textPrimary};
  background: #efeaf6;
  min-height: 100vh;
  font-family: 'SB Sans Text', sans-serif;
  --calc-grid-height: max(480px, calc(100vh - 344px));

  .calc-bar {
    min-height: 56px;
    padding: 0 22px;
    background: #34264f;
    color: white;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }
  .calc-brand, .calc-menu, .calc-profile {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .calc-brand { gap: 12px; font-size: 17px; font-weight: 600; }
  .calc-mark {
    display: grid;
    place-items: center;
    height: 32px;
    width: 32px;
    border-radius: 9px;
    color: #f3eaff;
    background: #604781;
  }
  .calc-menu span { color: #e2d5f3; font-size: 13px; cursor: pointer; }
  .calc-menu span:hover { color: white; }
  .calc-bar-icon { color: #e2d5f3; }
  .calc-bell { position: relative; }
  .calc-bell i {
    position: absolute;
    top: 6px;
    right: 7px;
    height: 7px;
    width: 7px;
    border-radius: 50%;
    background: #ff5b69;
  }
  .calc-avatar {
    display: grid;
    place-items: center;
    height: 32px;
    width: 32px;
    border-radius: 50%;
    font-size: 12px;
    font-weight: 600;
    color: #f3eaff;
    background: #604781;
  }
  .calc-title {
    padding: 18px 26px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .calc-title h1 {
    margin: 0;
    color: #29213d;
    font-family: 'SB Sans Display', sans-serif;
    font-size: clamp(24px, 2vw, 36px);
    font-weight: 600;
    line-height: 1.15;
  }
  .calc-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .calc-layout {
    display: grid;
    grid-template-columns: clamp(222px, 19vw, 340px) minmax(0, 1fr);
    gap: 16px;
    padding: 0 26px 22px;
    align-items: start;
  }
  .calc-layout[data-collapsed='true'] { grid-template-columns: 52px minmax(0, 1fr); }
  .calc-card {
    min-width: 0;
    background: ${surfaceSolidCard};
    border: 1px solid #e0d9eb;
    border-radius: 14px;
    box-shadow: 0 4px 16px #3726510c;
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
  .model-list { display: grid; gap: 6px; margin-top: 14px; }
  .model-option {
    width: 100%;
    background: transparent;
    color: ${textPrimary};
    border: 1px solid transparent;
    border-radius: 8px;
    padding: 10px 12px;
    text-align: left;
    cursor: pointer;
    font-family: inherit;
  }
  .model-option:hover { background: #f3edf9; }
  .model-option[aria-pressed='true'] {
    color: #29213d;
    background: #f3edf9;
    border-color: #e0d9eb;
    box-shadow: inset 3px 0 #6742ad;
  }
  .model-option strong { display: block; font-size: 14px; font-weight: 600; }
  .model-option small, .model-empty { color: ${textSecondary}; font-size: 12px; margin-top: 2px; }
  .calc-editor { padding: 10px; position: relative; }
  .grid-tools {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 4px 4px 8px;
  }
  .grid-search { flex: 1; min-width: 150px; max-width: 240px; }
  .grid-actions { display: flex; align-items: center; gap: 4px; }
  .calc-editor:fullscreen { background: ${surfaceSolidCard}; overflow: auto; --calc-grid-height: calc(100vh - 130px); }
  .calc-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    min-height: 30px;
    padding: 4px 8px 0;
    color: #6c627e;
    font-size: 12px;
  }
  @media (max-width: 860px) {
    .calc-layout, .calc-layout[data-collapsed='true'] { grid-template-columns: minmax(0, 1fr); gap: 10px; }
    .model-panel[data-collapsed='true'] { padding: 4px 12px; }
  }
`;
