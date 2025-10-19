'use client';

import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';

const DrawingCanvas = forwardRef(({ width, height, onExport, isVisible, drawingEnabled = true, pageNumber, initialDrawing, onDrawingChange }, ref) => {
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [context, setContext] = useState(null);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#000000');
  const [brushSize, setBrushSize] = useState(3);
  const [history, setHistory] = useState([]);
  const [historyStep, setHistoryStep] = useState(-1);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const isInitialized = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas && !isInitialized.current) {
      const ctx = canvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      setContext(ctx);
      
      // Load initial drawing if it exists
      if (initialDrawing) {
        const img = new Image();
        img.src = initialDrawing;
        img.onload = () => {
          ctx.drawImage(img, 0, 0);
          setHistory([initialDrawing]);
          setHistoryStep(0);
        };
      } else {
        // Save initial blank state
        const initialState = canvas.toDataURL();
        setHistory([initialState]);
        setHistoryStep(0);
      }
      
      isInitialized.current = true;
    }
    
    return () => {
      isInitialized.current = false;
    };
  }, [width, height, initialDrawing]);

  const saveToHistory = (canvas) => {
    const dataUrl = canvas.toDataURL();
    setHistory(prev => {
      const newHistory = prev.slice(0, historyStep + 1);
      return [...newHistory, dataUrl];
    });
    setHistoryStep(prev => prev + 1);
    
    // Notify parent of drawing change
    if (onDrawingChange) {
      onDrawingChange(dataUrl);
    }
  };

  // Helper function to get coordinates from mouse or touch events
  const getCoordinates = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    let x, y;
    
    if (e.touches && e.touches.length > 0) {
      // Touch event
      x = e.touches[0].clientX - rect.left;
      y = e.touches[0].clientY - rect.top;
    } else if (e.clientX !== undefined) {
      // Mouse event
      x = e.clientX - rect.left;
      y = e.clientY - rect.top;
    } else {
      return null;
    }
    
    return { x, y };
  };

  // Helper function to set drawing style
  const setDrawingStyle = () => {
    if (!context) return;
    
    if (tool === 'eraser') {
      context.globalCompositeOperation = 'destination-out';
      context.lineWidth = brushSize * 2; // Reduced from 3 to make eraser less aggressive
      context.globalAlpha = 1.0;
    } else if (tool === 'highlighter') {
      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 0.15;
      context.lineWidth = brushSize * 4;
      context.strokeStyle = color;
    } else {
      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 1.0;
      context.lineWidth = brushSize;
      context.strokeStyle = color;
    }
  };

  const startDrawing = (e) => {
    if (!context) return;
    e.preventDefault(); // Prevent scrolling on touch devices
    
    const coords = getCoordinates(e);
    if (!coords) return;

    setIsDrawing(true);
    setDrawingStyle();
    context.beginPath();
    context.moveTo(coords.x, coords.y);
    
    // For eraser, use smaller strokes to prevent erasing everything
    if (tool === 'eraser') {
      // Start a new path for each stroke segment
      context.arc(coords.x, coords.y, context.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      // Draw a dot immediately for single clicks/taps
      context.lineTo(coords.x + 0.1, coords.y + 0.1);
      context.stroke();
    }
  };

  const draw = (e) => {
    if (!isDrawing || !context) return;
    e.preventDefault(); // Prevent scrolling on touch devices

    const coords = getCoordinates(e);
    if (!coords) return;

    setDrawingStyle();
    context.lineTo(coords.x, coords.y);
    context.stroke();
  };

  const stopDrawing = () => {
    if (isDrawing && context) {
      context.closePath();
      setIsDrawing(false);
      
      // Only save to history after a complete stroke (not every pixel)
      saveToHistory(canvasRef.current);
    }
  };

  // Touch event handlers
  const handleTouchStart = (e) => {
    startDrawing(e);
  };

  const handleTouchMove = (e) => {
    draw(e);
  };

  const handleTouchEnd = (e) => {
    e.preventDefault();
    stopDrawing();
  };

  const undo = () => {
    if (historyStep > 0) {
      const newStep = historyStep - 1;
      setHistoryStep(newStep);
      const img = new Image();
      img.src = history[newStep];
      img.onload = () => {
        context.clearRect(0, 0, width, height);
        context.drawImage(img, 0, 0);
        
        // Notify parent of drawing change
        if (onDrawingChange) {
          onDrawingChange(history[newStep]);
        }
      };
    }
  };

  const redo = () => {
    if (historyStep < history.length - 1) {
      const newStep = historyStep + 1;
      setHistoryStep(newStep);
      const img = new Image();
      img.src = history[newStep];
      img.onload = () => {
        context.clearRect(0, 0, width, height);
        context.drawImage(img, 0, 0);
        
        // Notify parent of drawing change
        if (onDrawingChange) {
          onDrawingChange(history[newStep]);
        }
      };
    }
  };

  const clearCanvas = () => {
    if (context) {
      context.clearRect(0, 0, width, height);
      saveToHistory(canvasRef.current);
    }
  };

  const exportCanvas = () => {
    if (canvasRef.current && onExport) {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      onExport(dataUrl);
    }
  };

  const quickColors = ['#000000', '#FF0000', '#0000FF', '#00FF00', '#FFFF00', '#FF00FF'];

  // Expose the canvas ref to parent component
  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current
  }));

  return (
    <div className="relative w-full h-full">
      {/* Vertical Sticky Drawing Toolbar - Condensed */}
      {drawingEnabled && (
        <div className="fixed left-4 top-[180px] bg-white rounded-lg shadow-xl border-2 border-gray-300 p-2 z-50 max-h-[calc(100vh-200px)] overflow-y-auto">
          <div className="flex flex-col space-y-2 w-40">
            {/* Tool Selection */}
            <div>
              <span className="text-xs font-bold text-gray-700 mb-1.5 block">TOOLS</span>
              <div className="flex flex-col space-y-1">
                <button
                  onClick={() => setTool('pen')}
                  className={`flex items-center space-x-1.5 px-2 py-1.5 rounded transition-all text-xs ${
                    tool === 'pen' ? 'bg-indigo-600 text-white shadow-md' : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                  title="Pen"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  <span className="font-medium">Pen</span>
                </button>
                
                <button
                  onClick={() => setTool('highlighter')}
                  className={`flex items-center space-x-1.5 px-2 py-1.5 rounded transition-all text-xs ${
                    tool === 'highlighter' ? 'bg-yellow-500 text-white shadow-md' : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                  title="Highlighter"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M18.5 1.15C17.97 1.15 17.46 1.36 17.07 1.74L3.74 15.07C3.36 15.46 3.15 15.97 3.15 16.5C3.15 17.03 3.36 17.54 3.74 17.93L5.57 19.76C5.96 20.14 6.47 20.35 7 20.35C7.53 20.35 8.04 20.14 8.43 19.76L21.76 6.43C22.14 6.04 22.35 5.53 22.35 5C22.35 4.47 22.14 3.96 21.76 3.57L19.93 1.74C19.54 1.36 19.03 1.15 18.5 1.15M18.5 3.27L20.23 5L19.08 6.15L17.35 4.42M15.92 5.85L17.65 7.58L8.43 16.8L6.7 15.07M2 20.5V22.5H22V20.5H2Z" />
                  </svg>
                  <span className="font-medium">Highlight</span>
                </button>
                
                <button
                  onClick={() => setTool('eraser')}
                  className={`flex items-center space-x-1.5 px-2 py-1.5 rounded transition-all text-xs ${
                    tool === 'eraser' ? 'bg-red-600 text-white shadow-md' : 'bg-gray-100 hover:bg-gray-200 text-gray-800'
                  }`}
                  title="Eraser"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  <span className="font-medium">Eraser</span>
                </button>
              </div>
            </div>

            <div className="border-t border-gray-300"></div>

            {/* Color Selection */}
            <div>
              <span className="text-xs font-bold text-gray-700 mb-1.5 block">COLOR</span>
              <div className="grid grid-cols-3 gap-1">
                {quickColors.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-full h-7 rounded border-2 hover:border-gray-600 transition-all ${
                      color === c ? 'border-gray-800 ring-2 ring-gray-400 scale-105' : 'border-gray-300'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>
              <button
                onClick={() => setShowColorPicker(!showColorPicker)}
                className="w-full mt-1.5 h-7 rounded border-2 border-gray-400 hover:border-gray-600 transition-all text-xs font-medium text-gray-700 bg-gray-50"
                title="More Colors"
              >
                More...
              </button>
              {showColorPicker && (
                <div className="absolute left-full ml-2 top-0 bg-white rounded-lg shadow-xl border-2 border-gray-300 p-2 z-50">
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-32 h-24 rounded cursor-pointer"
                  />
                </div>
              )}
            </div>

            <div className="border-t border-gray-300"></div>

            {/* Brush Size */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-bold text-gray-700">SIZE</span>
                <span className="text-xs font-bold text-gray-800">{brushSize}px</span>
              </div>
              <input
                type="range"
                min="1"
                max="20"
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full h-1.5 bg-gray-300 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              />
            </div>

            <div className="border-t border-gray-300"></div>

            {/* Actions */}
            <div className="flex flex-col space-y-1">
              <button
                onClick={undo}
                disabled={historyStep <= 0}
                className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed text-gray-800 transition-all text-xs"
                title="Undo"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
                <span className="font-medium">Undo</span>
              </button>
              
              <button
                onClick={redo}
                disabled={historyStep >= history.length - 1}
                className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed text-gray-800 transition-all text-xs"
                title="Redo"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 10h-10a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" />
                </svg>
                <span className="font-medium">Redo</span>
              </button>
              
              <button
                onClick={clearCanvas}
                className="flex items-center justify-center space-x-1.5 px-2 py-1.5 rounded bg-red-100 hover:bg-red-200 text-red-700 transition-all text-xs"
                title="Clear All"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                <span className="font-medium">Clear</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawing Canvas */}
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        onMouseDown={drawingEnabled ? startDrawing : undefined}
        onMouseMove={drawingEnabled ? draw : undefined}
        onMouseUp={drawingEnabled ? stopDrawing : undefined}
        onMouseLeave={drawingEnabled ? stopDrawing : undefined}
        onTouchStart={drawingEnabled ? handleTouchStart : undefined}
        onTouchMove={drawingEnabled ? handleTouchMove : undefined}
        onTouchEnd={drawingEnabled ? handleTouchEnd : undefined}
        onTouchCancel={drawingEnabled ? handleTouchEnd : undefined}
        className="absolute inset-0 cursor-crosshair"
        style={{ 
          touchAction: 'none',
          pointerEvents: drawingEnabled ? 'auto' : 'none',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none'
        }}
      />
    </div>
  );
});

DrawingCanvas.displayName = 'DrawingCanvas';

export default DrawingCanvas;
