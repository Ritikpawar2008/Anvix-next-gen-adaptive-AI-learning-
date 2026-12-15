import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stage, Layer, Rect, Circle, Line, Arrow, Text, Group, Transformer } from 'react-konva';
import {
  ArrowLeft,
  ArrowUpRight,
  Circle as CircleIcon,
  Highlighter,
  Hand,
  MousePointer2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import { BOARD_HEIGHT, BOARD_WIDTH, DEMO_STEPS } from './demoSteps';
import './konvaPrototype.css';

const TOOL_OPTIONS = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'pan', label: 'Pan', icon: Hand },
  { id: 'draw', label: 'Pen', icon: Pencil },
  { id: 'highlight', label: 'Highlight', icon: Highlighter },
  { id: 'rect', label: 'Box', icon: Square },
  { id: 'circle', label: 'Circle', icon: CircleIcon },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'text', label: 'Text', icon: Type },
];

const INK_COLORS = [
  { id: 'black', hex: '#050505', label: 'Ink Black' },
  { id: 'sky', hex: '#38BDF8', label: 'ANVIX Sky Blue' },
  { id: 'deep-sky', hex: '#0284C7', label: 'Deep Cyan' },
];

const GRID_SPACING = 40;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getElementBounds(el) {
  if (el.kind === 'rect') {
    return {
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
    };
  }
  if (el.kind === 'circle') {
    return {
      x: el.x - el.radius,
      y: el.y - el.radius,
      width: el.radius * 2,
      height: el.radius * 2,
    };
  }
  if (el.kind === 'text') {
    const lines = String(el.text || '').split('\n').length;
    const height = Math.max(28, lines * (el.fontSize || 18) * 1.25);
    return {
      x: el.x,
      y: el.y,
      width: el.width || 180,
      height,
    };
  }
  const pts = el.points || [];
  if (pts.length < 2) {
    return { x: el.x || 0, y: el.y || 0, width: 0, height: 0 };
  }
  const offsetX = el.x || 0;
  const offsetY = el.y || 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i] + offsetX;
    const py = pts[i + 1] + offsetY;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(4, maxX - minX),
    height: Math.max(4, maxY - minY),
  };
}

function rectsIntersect(a, b) {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

function buildDemoElementsForStep(stepCount) {
  const collected = [];
  for (let i = 0; i < stepCount && i < DEMO_STEPS.length; i += 1) {
    for (const item of DEMO_STEPS[i].elements) {
      collected.push({ ...item, isDemo: true });
    }
  }
  return collected;
}

export default function KonvaPrototypePage() {
  const viewportRef = useRef(null);
  const stageRef = useRef(null);
  const transformerRef = useRef(null);
  const nodeRefs = useRef(new Map());
  const idCounterRef = useRef(1);

  const [viewportSize, setViewportSize] = useState({ width: 960, height: 560 });
  const [activeTool, setActiveTool] = useState('select');
  const [strokeColor, setStrokeColor] = useState('#050505');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);

  const [elements, setElements] = useState(() => buildDemoElementsForStep(1));
  const [selectedIds, setSelectedIds] = useState([]);
  const [draftElement, setDraftElement] = useState(null);
  const [selectionBox, setSelectionBox] = useState(null);
  const [editingText, setEditingText] = useState(null);

  const [demoStep, setDemoStep] = useState(1);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  const interactionRef = useRef({
    mode: null,
    startBoard: null,
    startClient: null,
    startPan: null,
  });

  const nextId = useCallback((prefix) => {
    const num = idCounterRef.current;
    idCounterRef.current += 1;
    return `${prefix}-${num}`;
  }, []);

  const fitScale = useMemo(() => {
    const sx = viewportSize.width / BOARD_WIDTH;
    const sy = viewportSize.height / BOARD_HEIGHT;
    return Math.max(0.2, Math.min(sx, sy));
  }, [viewportSize.height, viewportSize.width]);

  const baseOffset = useMemo(
    () => ({
      x: (viewportSize.width - BOARD_WIDTH * fitScale) / 2,
      y: (viewportSize.height - BOARD_HEIGHT * fitScale) / 2,
    }),
    [fitScale, viewportSize.height, viewportSize.width],
  );

  const totalScale = fitScale * zoom;
  const stageX = baseOffset.x + pan.x;
  const stageY = baseOffset.y + pan.y;

  const effectiveTool = isSpacePressed ? 'pan' : activeTool;

  // Measure responsive canvas container via ResizeObserver
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keyboard shortcuts (Space to pan, Delete/Backspace to remove selected, Escape to clear)
  useEffect(() => {
    const onKeyDown = (event) => {
      if (editingText) return;
      if (event.code === 'Space' && !event.repeat) {
        if (document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
          event.preventDefault();
          setIsSpacePressed(true);
        }
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.length > 0) {
        if (document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
          event.preventDefault();
          setElements((prev) => prev.filter((item) => !selectedIds.includes(item.id)));
          setSelectedIds([]);
        }
      } else if (event.key === 'Escape') {
        setSelectedIds([]);
        setDraftElement(null);
        setSelectionBox(null);
      }
    };

    const onKeyUp = (event) => {
      if (event.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [editingText, selectedIds]);

  // Attach Konva Transformer to selected nodes
  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const nodes = selectedIds
      .map((id) => nodeRefs.current.get(id))
      .filter(Boolean);
    transformer.nodes(nodes);
    transformer.getLayer()?.batchDraw();
  }, [elements, selectedIds]);

  // Auto-advance step-by-step demonstration
  useEffect(() => {
    if (!isAutoPlaying) return undefined;
    const timer = window.setInterval(() => {
      setDemoStep((prev) => {
        const next = prev >= DEMO_STEPS.length ? 1 : prev + 1;
        setElements((curr) => [
          ...curr.filter((item) => !item.isDemo),
          ...buildDemoElementsForStep(next),
        ]);
        return next;
      });
    }, 1900);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying]);

  const applyDemoStep = useCallback((nextStep) => {
    const bounded = clamp(nextStep, 0, DEMO_STEPS.length);
    setDemoStep(bounded);
    setElements((prev) => [
      ...prev.filter((item) => !item.isDemo),
      ...buildDemoElementsForStep(bounded),
    ]);
    setSelectedIds([]);
  }, []);

  const getBoardCoords = useCallback((stage) => {
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    return {
      x: (pointer.x - stage.x()) / stage.scaleX(),
      y: (pointer.y - stage.y()) / stage.scaleY(),
    };
  }, []);

  const zoomAroundPoint = useCallback(
    (nextZoomRaw, clientX, clientY) => {
      const nextZoom = clamp(nextZoomRaw, 0.4, 3.0);
      const oldTotalScale = fitScale * zoom;
      const newTotalScale = fitScale * nextZoom;
      const boardPtX = (clientX - (baseOffset.x + pan.x)) / oldTotalScale;
      const boardPtY = (clientY - (baseOffset.y + pan.y)) / oldTotalScale;
      const nextPanX = clientX - boardPtX * newTotalScale - baseOffset.x;
      const nextPanY = clientY - boardPtY * newTotalScale - baseOffset.y;
      setZoom(nextZoom);
      setPan({ x: nextPanX, y: nextPanY });
    },
    [baseOffset.x, baseOffset.y, fitScale, pan.x, pan.y, zoom],
  );

  const handleWheel = useCallback(
    (event) => {
      event.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      const factor = event.evt.deltaY > 0 ? 0.9 : 1.1;
      zoomAroundPoint(zoom * factor, pointer.x, pointer.y);
    },
    [zoom, zoomAroundPoint],
  );

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const openTextEditor = useCallback(
    (element) => {
      setEditingText({
        id: element.id,
        value: element.text,
        screenX: stageX + element.x * totalScale,
        screenY: stageY + element.y * totalScale,
        fontSize: Math.max(13, (element.fontSize || 18) * totalScale),
      });
    },
    [stageX, stageY, totalScale],
  );

  const commitTextEdit = useCallback(() => {
    if (!editingText) return;
    const trimmed = editingText.value;
    setElements((prev) => {
      if (!trimmed.trim()) {
        return prev.filter((item) => item.id !== editingText.id);
      }
      return prev.map((item) =>
        item.id === editingText.id ? { ...item, text: trimmed } : item,
      );
    });
    setEditingText(null);
  }, [editingText]);

  const handleStageMouseDown = useCallback(
    (event) => {
      if (editingText) {
        commitTextEdit();
        return;
      }

      const stage = event.target.getStage();
      if (!stage) return;
      const pointer = stage.getPointerPosition();
      const boardPt = getBoardCoords(stage);
      if (!pointer || !boardPt) return;

      // Middle-click or Pan tool starts panning immediately
      if (event.evt.button === 1 || effectiveTool === 'pan') {
        interactionRef.current = {
          mode: 'pan',
          startClient: pointer,
          startPan: { ...pan },
        };
        return;
      }

      const clickedEmptyBoard =
        event.target === stage || event.target.name() === 'board-backdrop';

      if (effectiveTool === 'select') {
        if (clickedEmptyBoard) {
          setSelectedIds([]);
          interactionRef.current = {
            mode: 'marquee',
            startBoard: boardPt,
          };
          setSelectionBox({ x: boardPt.x, y: boardPt.y, width: 0, height: 0 });
        }
        return;
      }

      if (effectiveTool === 'text') {
        interactionRef.current = {
          mode: 'text',
          startBoard: boardPt,
        };
        return;
      }

      if (effectiveTool === 'draw') {
        const stroke = {
          id: nextId('stroke'),
          kind: 'line',
          x: 0,
          y: 0,
          points: [boardPt.x, boardPt.y],
          stroke: strokeColor,
          strokeWidth: 3,
          opacity: 1,
        };
        interactionRef.current = { mode: 'draw', startBoard: boardPt };
        setDraftElement(stroke);
        return;
      }

      if (effectiveTool === 'highlight') {
        const highlightStroke = {
          id: nextId('highlight'),
          kind: 'highlight',
          x: 0,
          y: 0,
          points: [boardPt.x, boardPt.y],
          stroke: '#38BDF8',
          strokeWidth: 24,
          opacity: 0.34,
        };
        interactionRef.current = { mode: 'highlight', startBoard: boardPt };
        setDraftElement(highlightStroke);
        return;
      }

      if (effectiveTool === 'rect') {
        const rectDraft = {
          id: nextId('rect'),
          kind: 'rect',
          x: boardPt.x,
          y: boardPt.y,
          width: 4,
          height: 4,
          fill: '#FFFFFF',
          stroke: strokeColor,
          strokeWidth: 2,
          cornerRadius: 8,
        };
        interactionRef.current = { mode: 'rect', startBoard: boardPt };
        setDraftElement(rectDraft);
        return;
      }

      if (effectiveTool === 'circle') {
        const circleDraft = {
          id: nextId('circle'),
          kind: 'circle',
          x: boardPt.x,
          y: boardPt.y,
          radius: 4,
          fill: '#FFFFFF',
          stroke: strokeColor,
          strokeWidth: 2,
        };
        interactionRef.current = { mode: 'circle', startBoard: boardPt };
        setDraftElement(circleDraft);
        return;
      }

      if (effectiveTool === 'arrow') {
        const arrowDraft = {
          id: nextId('arrow'),
          kind: 'arrow',
          x: 0,
          y: 0,
          points: [boardPt.x, boardPt.y, boardPt.x + 2, boardPt.y + 2],
          stroke: strokeColor,
          fill: strokeColor,
          strokeWidth: 3,
        };
        interactionRef.current = { mode: 'arrow', startBoard: boardPt };
        setDraftElement(arrowDraft);
      }
    },
    [
      commitTextEdit,
      editingText,
      effectiveTool,
      getBoardCoords,
      nextId,
      pan,
      strokeColor,
    ],
  );

  const handleStageMouseMove = useCallback(
    (event) => {
      const state = interactionRef.current;
      if (!state.mode) return;
      const stage = event.target.getStage();
      if (!stage) return;

      if (state.mode === 'pan') {
        const pointer = stage.getPointerPosition();
        if (!pointer || !state.startClient || !state.startPan) return;
        setPan({
          x: state.startPan.x + (pointer.x - state.startClient.x),
          y: state.startPan.y + (pointer.y - state.startClient.y),
        });
        return;
      }

      const boardPt = getBoardCoords(stage);
      if (!boardPt || !state.startBoard) return;

      if (state.mode === 'marquee') {
        const x = Math.min(state.startBoard.x, boardPt.x);
        const y = Math.min(state.startBoard.y, boardPt.y);
        const width = Math.abs(boardPt.x - state.startBoard.x);
        const height = Math.abs(boardPt.y - state.startBoard.y);
        setSelectionBox({ x, y, width, height });
        return;
      }

      if (state.mode === 'draw' || state.mode === 'highlight') {
        setDraftElement((prev) =>
          prev
            ? { ...prev, points: [...prev.points, boardPt.x, boardPt.y] }
            : null,
        );
        return;
      }

      if (state.mode === 'rect') {
        setDraftElement((prev) =>
          prev
            ? {
                ...prev,
                x: Math.min(state.startBoard.x, boardPt.x),
                y: Math.min(state.startBoard.y, boardPt.y),
                width: Math.abs(boardPt.x - state.startBoard.x),
                height: Math.abs(boardPt.y - state.startBoard.y),
              }
            : null,
        );
        return;
      }

      if (state.mode === 'circle') {
        const dx = boardPt.x - state.startBoard.x;
        const dy = boardPt.y - state.startBoard.y;
        const radius = Math.max(4, Math.hypot(dx, dy));
        setDraftElement((prev) => (prev ? { ...prev, radius } : null));
        return;
      }

      if (state.mode === 'arrow') {
        setDraftElement((prev) =>
          prev
            ? {
                ...prev,
                points: [
                  state.startBoard.x,
                  state.startBoard.y,
                  boardPt.x,
                  boardPt.y,
                ],
              }
            : null,
        );
      }
    },
    [getBoardCoords],
  );

  const handleStageMouseUp = useCallback(() => {
    const state = interactionRef.current;
    if (!state.mode) return;

    if (state.mode === 'text' && state.startBoard) {
      const newText = {
        id: nextId('text'),
        kind: 'text',
        x: state.startBoard.x,
        y: state.startBoard.y,
        text: 'Double-click to edit',
        fontSize: 20,
        fontFamily: 'Inter, sans-serif',
        fill: strokeColor,
        width: 240,
      };
      setElements((prev) => [...prev, newText]);
      setSelectedIds([newText.id]);
      setActiveTool('select');
      openTextEditor(newText);
    } else if (state.mode === 'marquee' && selectionBox) {
      if (selectionBox.width > 6 || selectionBox.height > 6) {
        const hits = elements
          .filter((el) => rectsIntersect(getElementBounds(el), selectionBox))
          .map((el) => el.id);
        setSelectedIds(hits);
      }
      setSelectionBox(null);
    } else if (draftElement) {
      let finalized = draftElement;
      if (draftElement.kind === 'rect' && (draftElement.width < 14 || draftElement.height < 14)) {
        finalized = { ...draftElement, width: 160, height: 90 };
      } else if (draftElement.kind === 'circle' && draftElement.radius < 14) {
        finalized = { ...draftElement, radius: 48 };
      } else if (draftElement.kind === 'arrow') {
        const [x1, y1, x2, y2] = draftElement.points;
        if (Math.hypot(x2 - x1, y2 - y1) < 16) {
          finalized = { ...draftElement, points: [x1, y1, x1 + 140, y1] };
        }
      } else if (
        (draftElement.kind === 'line' || draftElement.kind === 'highlight') &&
        draftElement.points.length < 4
      ) {
        const [px, py] = draftElement.points;
        finalized = { ...draftElement, points: [px, py, px + 2, py + 2] };
      }

      setElements((prev) => [...prev, finalized]);
      if (finalized.kind !== 'line' && finalized.kind !== 'highlight') {
        setSelectedIds([finalized.id]);
      }
      setDraftElement(null);
    }

    interactionRef.current = {
      mode: null,
      startBoard: null,
      startClient: null,
      startPan: null,
    };
  }, [draftElement, elements, nextId, openTextEditor, selectionBox, strokeColor]);

  const handleSelectElement = useCallback(
    (elementId, event) => {
      if (effectiveTool !== 'select') return;
      event.cancelBubble = true;
      if (event.evt.shiftKey) {
        setSelectedIds((prev) =>
          prev.includes(elementId)
            ? prev.filter((id) => id !== elementId)
            : [...prev, elementId],
        );
      } else {
        setSelectedIds([elementId]);
      }
    },
    [effectiveTool],
  );

  const handleDragEnd = useCallback((elementId, event) => {
    const node = event.target;
    setElements((prev) =>
      prev.map((el) =>
        el.id === elementId ? { ...el, x: node.x(), y: node.y() } : el,
      ),
    );
  }, []);

  const handleTransformEnd = useCallback((elementId, event) => {
    const node = event.target;
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);

    setElements((prev) =>
      prev.map((el) => {
        if (el.id !== elementId) return el;
        if (el.kind === 'rect') {
          return {
            ...el,
            x: node.x(),
            y: node.y(),
            width: Math.max(24, el.width * scaleX),
            height: Math.max(24, el.height * scaleY),
          };
        }
        if (el.kind === 'circle') {
          return {
            ...el,
            x: node.x(),
            y: node.y(),
            radius: Math.max(16, el.radius * Math.max(scaleX, scaleY)),
          };
        }
        if (el.kind === 'text') {
          return {
            ...el,
            x: node.x(),
            y: node.y(),
            width: Math.max(60, (el.width || 180) * scaleX),
          };
        }
        if (el.points) {
          return {
            ...el,
            x: node.x(),
            y: node.y(),
            points: el.points.map((val, idx) =>
              idx % 2 === 0 ? val * scaleX : val * scaleY,
            ),
          };
        }
        return { ...el, x: node.x(), y: node.y() };
      }),
    );
  }, []);

  const registerNodeRef = useCallback(
    (id) => (node) => {
      if (node) {
        nodeRefs.current.set(id, node);
      } else {
        nodeRefs.current.delete(id);
      }
    },
    [],
  );

  const activeStepData = demoStep > 0 ? DEMO_STEPS[demoStep - 1] : null;
  const highlightedDemoBounds = useMemo(() => {
    if (!activeStepData?.highlightId) return null;
    const target = elements.find((item) => item.id === activeStepData.highlightId);
    if (!target) return null;
    return getElementBounds(target);
  }, [activeStepData, elements]);

  const highlightLayerElements = useMemo(() => {
    const base = elements.filter((el) => el.kind === 'highlight');
    if (draftElement?.kind === 'highlight') {
      return [...base, draftElement];
    }
    return base;
  }, [draftElement, elements]);

  const mainLayerElements = useMemo(() => {
    const base = elements.filter((el) => el.kind !== 'highlight');
    if (draftElement && draftElement.kind !== 'highlight') {
      return [...base, draftElement];
    }
    return base;
  }, [draftElement, elements]);

  const gridLines = useMemo(() => {
    const lines = [];
    for (let x = GRID_SPACING; x < BOARD_WIDTH; x += GRID_SPACING) {
      lines.push([x, 0, x, BOARD_HEIGHT]);
    }
    for (let y = GRID_SPACING; y < BOARD_HEIGHT; y += GRID_SPACING) {
      lines.push([0, y, BOARD_WIDTH, y]);
    }
    return lines;
  }, []);

  const renderElement = (el) => {
    const isDraggable = effectiveTool === 'select';
    const isSelected = selectedIds.includes(el.id);
    const commonProps = {
      ref: registerNodeRef(el.id),
      draggable: isDraggable,
      onClick: (e) => handleSelectElement(el.id, e),
      onTap: (e) => handleSelectElement(el.id, e),
      onDragEnd: (e) => handleDragEnd(el.id, e),
      onTransformEnd: (e) => handleTransformEnd(el.id, e),
    };

    if (el.kind === 'rect') {
      return (
        <Rect
          key={el.id}
          {...commonProps}
          x={el.x}
          y={el.y}
          width={el.width}
          height={el.height}
          fill={el.fill}
          stroke={isSelected ? '#38BDF8' : el.stroke}
          strokeWidth={isSelected ? 3 : el.strokeWidth}
          cornerRadius={el.cornerRadius || 0}
          shadowColor={isSelected ? '#38BDF8' : 'rgba(5,5,5,0.08)'}
          shadowBlur={isSelected ? 12 : 6}
          shadowOffsetY={2}
        />
      );
    }

    if (el.kind === 'circle') {
      return (
        <Circle
          key={el.id}
          {...commonProps}
          x={el.x}
          y={el.y}
          radius={el.radius}
          fill={el.fill}
          stroke={isSelected ? '#38BDF8' : el.stroke}
          strokeWidth={isSelected ? 3 : el.strokeWidth}
          shadowColor={isSelected ? '#38BDF8' : 'rgba(5,5,5,0.08)'}
          shadowBlur={isSelected ? 12 : 6}
          shadowOffsetY={2}
        />
      );
    }

    if (el.kind === 'arrow') {
      return (
        <Arrow
          key={el.id}
          {...commonProps}
          x={el.x || 0}
          y={el.y || 0}
          points={el.points}
          stroke={isSelected ? '#0284C7' : el.stroke}
          fill={isSelected ? '#0284C7' : el.fill}
          strokeWidth={el.strokeWidth || 3}
          pointerLength={12}
          pointerWidth={10}
          hitStrokeWidth={16}
        />
      );
    }

    if (el.kind === 'text') {
      return (
        <Text
          key={el.id}
          {...commonProps}
          x={el.x}
          y={el.y}
          text={el.text}
          fontSize={el.fontSize || 18}
          fontFamily={el.fontFamily || 'Inter, sans-serif'}
          fontStyle={el.fontStyle || 'normal'}
          fill={el.fill || '#050505'}
          width={el.width || 220}
          align={el.align || 'left'}
          lineHeight={1.3}
          onDblClick={() => openTextEditor(el)}
          onDblTap={() => openTextEditor(el)}
        />
      );
    }

    return (
      <Line
        key={el.id}
        {...commonProps}
        x={el.x || 0}
        y={el.y || 0}
        points={el.points}
        stroke={el.stroke}
        strokeWidth={el.strokeWidth}
        opacity={el.opacity ?? 1}
        tension={el.kind === 'highlight' ? 0.2 : 0.35}
        lineCap="round"
        lineJoin="round"
        hitStrokeWidth={18}
      />
    );
  };

  return (
    <div className="konva-proto-shell">
      <header className="konva-proto-header">
        <div className="konva-proto-brand">
          <a href="/" className="konva-proto-back">
            <ArrowLeft size={14} />
            <span>Landing</span>
          </a>
          <div className="konva-proto-title-wrap">
            <span className="konva-proto-kicker">ISOLATED COMPATIBILITY PROTOTYPE</span>
            <h1 className="konva-proto-title">ANVIX Mentor — Konva 1200×700 Teaching Canvas</h1>
          </div>
        </div>

        <div className="konva-proto-meta">
          <span className="konva-proto-pill">Board: 1200×700</span>
          <span className="konva-proto-pill">Zoom: {Math.round(zoom * 100)}%</span>
          <span className="konva-proto-pill is-accent">
            Scale: {(totalScale * 100).toFixed(0)}% | Items: {elements.length}
          </span>
        </div>
      </header>

      <main className="konva-proto-workspace">
        <section className="konva-proto-stage-col">
          <div className="konva-proto-toolbar" role="toolbar" aria-label="Canvas tools">
            <div className="konva-tool-group">
              {TOOL_OPTIONS.map((tool) => {
                const Icon = tool.icon;
                const isActive = effectiveTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className={`konva-tool-btn ${isActive ? 'is-active' : ''}`}
                    onClick={() => setActiveTool(tool.id)}
                    aria-pressed={isActive}
                  >
                    <Icon size={15} />
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="konva-tool-group">
              {INK_COLORS.map((swatch) => (
                <button
                  key={swatch.id}
                  type="button"
                  title={swatch.label}
                  aria-label={swatch.label}
                  className={`konva-swatch-btn ${strokeColor === swatch.hex ? 'is-active' : ''}`}
                  style={{ backgroundColor: swatch.hex }}
                  onClick={() => setStrokeColor(swatch.hex)}
                />
              ))}

              <div className="konva-tool-divider" />

              <button
                type="button"
                className="konva-tool-btn"
                title="Zoom Out"
                onClick={() =>
                  zoomAroundPoint(zoom * 0.85, viewportSize.width / 2, viewportSize.height / 2)
                }
              >
                <ZoomOut size={15} />
              </button>
              <button
                type="button"
                className="konva-tool-btn"
                title="Zoom In"
                onClick={() =>
                  zoomAroundPoint(zoom * 1.15, viewportSize.width / 2, viewportSize.height / 2)
                }
              >
                <ZoomIn size={15} />
              </button>
              <button
                type="button"
                className="konva-tool-btn"
                title="Reset Zoom & Pan"
                onClick={handleResetView}
              >
                <Maximize2 size={15} />
                <span>Fit</span>
              </button>

              <div className="konva-tool-divider" />

              <button
                type="button"
                className="konva-tool-btn is-danger"
                disabled={selectedIds.length === 0}
                onClick={() => {
                  setElements((prev) => prev.filter((item) => !selectedIds.includes(item.id)));
                  setSelectedIds([]);
                }}
              >
                <Trash2 size={15} />
                <span>Delete</span>
              </button>
              <button
                type="button"
                className="konva-tool-btn is-danger"
                onClick={() => {
                  setElements((prev) => prev.filter((item) => item.isDemo));
                  setSelectedIds([]);
                }}
              >
                <span>Clear Ink</span>
              </button>
            </div>
          </div>

          <div
            ref={viewportRef}
            className="konva-board-viewport"
            style={{
              cursor:
                effectiveTool === 'pan'
                  ? 'grab'
                  : effectiveTool === 'select'
                    ? 'default'
                    : 'crosshair',
            }}
          >
            <div className="konva-board-frame">
              <Stage
                ref={stageRef}
                width={viewportSize.width}
                height={viewportSize.height}
                scaleX={totalScale}
                scaleY={totalScale}
                x={stageX}
                y={stageY}
                onWheel={handleWheel}
                onMouseDown={handleStageMouseDown}
                onMouseMove={handleStageMouseMove}
                onMouseUp={handleStageMouseUp}
                onTouchStart={handleStageMouseDown}
                onTouchMove={handleStageMouseMove}
                onTouchEnd={handleStageMouseUp}
              >
                {/* Layer 1: 1200x700 Off-White Teaching Board + Subtle Grid */}
                <Layer>
                  <Rect
                    name="board-backdrop"
                    x={0}
                    y={0}
                    width={BOARD_WIDTH}
                    height={BOARD_HEIGHT}
                    fill="#FAFAF7"
                    stroke="rgba(23, 23, 23, 0.16)"
                    strokeWidth={2}
                    cornerRadius={6}
                  />
                  {gridLines.map((pts, idx) => (
                    <Line
                      key={`grid-${idx}`}
                      points={pts}
                      stroke="rgba(23, 23, 23, 0.05)"
                      strokeWidth={1}
                      listening={false}
                    />
                  ))}
                  <Group listening={false}>
                    <Rect
                      x={20}
                      y={20}
                      width={BOARD_WIDTH - 40}
                      height={BOARD_HEIGHT - 40}
                      stroke="rgba(56, 189, 248, 0.25)"
                      strokeWidth={1}
                      dash={[6, 6]}
                    />
                  </Group>
                </Layer>

                {/* Layer 2: Highlighter Wash Layer (below crisp ink & text) */}
                <Layer>{highlightLayerElements.map(renderElement)}</Layer>

                {/* Layer 3: Shapes, Arrows, Text, Freehand Ink + Focus Highlight */}
                <Layer>
                  {highlightedDemoBounds && (
                    <Rect
                      x={highlightedDemoBounds.x - 10}
                      y={highlightedDemoBounds.y - 10}
                      width={highlightedDemoBounds.width + 20}
                      height={highlightedDemoBounds.height + 20}
                      stroke="#38BDF8"
                      strokeWidth={3}
                      dash={[8, 5]}
                      fill="rgba(56, 189, 248, 0.08)"
                      cornerRadius={12}
                      listening={false}
                    />
                  )}
                  {mainLayerElements.map(renderElement)}
                  <Transformer
                    ref={transformerRef}
                    rotateEnabled={false}
                    borderStroke="#38BDF8"
                    borderStrokeWidth={2}
                    anchorStroke="#0284C7"
                    anchorFill="#FFFFFF"
                    anchorSize={8}
                    keepRatio={false}
                  />
                </Layer>

                {/* Layer 4: Marquee Selection Box */}
                <Layer listening={false}>
                  {selectionBox && (
                    <Rect
                      x={selectionBox.x}
                      y={selectionBox.y}
                      width={selectionBox.width}
                      height={selectionBox.height}
                      fill="rgba(56, 189, 248, 0.14)"
                      stroke="#38BDF8"
                      strokeWidth={2}
                      dash={[6, 4]}
                    />
                  )}
                </Layer>
              </Stage>

              {editingText && (
                <textarea
                  autoFocus
                  className="konva-text-editor"
                  style={{
                    left: editingText.screenX,
                    top: editingText.screenY,
                    fontSize: editingText.fontSize,
                    minWidth: 180,
                    minHeight: 44,
                  }}
                  value={editingText.value}
                  onChange={(e) =>
                    setEditingText((prev) =>
                      prev ? { ...prev, value: e.target.value } : null,
                    )
                  }
                  onBlur={commitTextEdit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      commitTextEdit();
                    } else if (e.key === 'Escape') {
                      setEditingText(null);
                    }
                  }}
                />
              )}
            </div>
          </div>

          <div className="konva-board-footer">
            <span>
              ACTIVE TOOL: <strong>{effectiveTool.toUpperCase()}</strong> · SELECTED:{' '}
              <strong>{selectedIds.length}</strong>
            </span>
            <span>
              WHEEL: ZOOM TO CURSOR · SPACE + DRAG: PAN · DBL-CLICK TEXT: EDIT
            </span>
          </div>
        </section>

        <aside className="konva-proto-sidebar">
          <div className="konva-side-card">
            <div className="konva-side-heading">
              <h2 className="konva-side-title">Step-by-Step Diagram Demo</h2>
              <span className="konva-side-badge">
                {demoStep} / {DEMO_STEPS.length}
              </span>
            </div>

            <div className="konva-demo-controls">
              <button
                type="button"
                className="konva-demo-btn"
                disabled={demoStep <= 0}
                onClick={() => {
                  setIsAutoPlaying(false);
                  applyDemoStep(demoStep - 1);
                }}
              >
                <SkipBack size={13} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                className="konva-demo-btn is-primary"
                onClick={() => setIsAutoPlaying((prev) => !prev)}
              >
                {isAutoPlaying ? <Pause size={13} /> : <Play size={13} />}
                <span>{isAutoPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                className="konva-demo-btn"
                disabled={demoStep >= DEMO_STEPS.length}
                onClick={() => {
                  setIsAutoPlaying(false);
                  applyDemoStep(demoStep + 1);
                }}
              >
                <span>Next</span>
                <SkipForward size={13} />
              </button>
              <button
                type="button"
                className="konva-demo-btn"
                onClick={() => {
                  setIsAutoPlaying(false);
                  applyDemoStep(1);
                }}
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>

            {activeStepData ? (
              <div className="konva-step-item is-current">
                <span className="konva-step-badge">{activeStepData.badge}</span>
                <span className="konva-step-name">{activeStepData.title}</span>
                <p className="konva-step-narration">{activeStepData.narration}</p>
              </div>
            ) : (
              <div className="konva-step-item">
                <span className="konva-step-badge">BLANK BOARD</span>
                <span className="konva-step-name">Ready for Step 1</span>
                <p className="konva-step-narration">
                  Click Next or Play to step through the CPU cycle diagram.
                </p>
              </div>
            )}

            <div className="konva-step-list">
              {DEMO_STEPS.map((step, index) => {
                const stepNum = index + 1;
                const isCurrent = demoStep === stepNum;
                const isCompleted = demoStep > stepNum;
                return (
                  <button
                    key={step.id}
                    type="button"
                    className={`konva-step-item ${
                      isCurrent ? 'is-current' : isCompleted ? 'is-completed' : ''
                    }`}
                    onClick={() => {
                      setIsAutoPlaying(false);
                      applyDemoStep(stepNum);
                    }}
                  >
                    <span className="konva-step-badge">{step.badge}</span>
                    <span className="konva-step-name">{step.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="konva-side-card">
            <h2 className="konva-side-title">Compatibility Notes</h2>
            <div className="konva-shortcut-list">
              <div className="konva-shortcut-row">
                <span>Drag box selection</span>
                <kbd className="konva-kbd">Select + Drag</kbd>
              </div>
              <div className="konva-shortcut-row">
                <span>Multi-select items</span>
                <kbd className="konva-kbd">Shift + Click</kbd>
              </div>
              <div className="konva-shortcut-row">
                <span>Temporary pan</span>
                <kbd className="konva-kbd">Space + Drag</kbd>
              </div>
              <div className="konva-shortcut-row">
                <span>Remove selected</span>
                <kbd className="konva-kbd">Del / Backspace</kbd>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
