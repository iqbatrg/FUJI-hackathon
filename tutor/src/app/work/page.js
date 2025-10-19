'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import DrawingCanvas from '@/components/DrawingCanvas';

// Dynamically import PDF components to avoid SSR issues
const Document = dynamic(
  () => import('react-pdf').then(mod => mod.Document),
  { ssr: false }
);
const Page = dynamic(
  () => import('react-pdf').then(mod => mod.Page),
  { ssr: false }
);

// Configure PDF.js worker to use local file
let pdfjs;
if (typeof window !== 'undefined') {
  pdfjs = require('react-pdf').pdfjs;
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

export default function Work() {
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageWidth, setPageWidth] = useState(800);
  const [pageHeight, setPageHeight] = useState(1132);
  const [showFileDrawer, setShowFileDrawer] = useState(false);
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [fileDrawings, setFileDrawings] = useState({}); // Store drawings per file, then per page
  const [isProcessingOCR, setIsProcessingOCR] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);
  const [isProcessingAnalysis, setIsProcessingAnalysis] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  // Mobile-safe audio unlock + fallback
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [showTapToPlay, setShowTapToPlay] = useState(false);
  const [pendingAudioUrl, setPendingAudioUrl] = useState(null);
  // Zoom state
  const [zoom, setZoom] = useState(1);
  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 3;

  // Speech recognition state
  const [isListening, setIsListening] = useState(false);
  const [speechTranscript, setSpeechTranscript] = useState('');
  const recognitionRef = useRef(null);
  const pendingOcrPromiseRef = useRef(null);

  // Refs for pinch-to-zoom
  const pinchStartDistanceRef = useRef(null);
  const pinchStartZoomRef = useRef(1);
  const isPinchingRef = useRef(false);

  const fileInputRef = useRef(null);
  const pdfPageRef = useRef(null);
  const drawingCanvasRef = useRef(null);
  const screenshotTimerRef = useRef(null);
  const audioRef = useRef(null);

  // Derived effective size with zoom
  const effectiveWidth = Math.round(pageWidth * zoom);
  const effectiveHeight = Math.round(pageHeight * zoom);

  const zoomIn = () => setZoom(z => Math.min(MAX_ZOOM, +(z + 0.1).toFixed(2)));
  const zoomOut = () => setZoom(z => Math.max(MIN_ZOOM, +(z - 0.1).toFixed(2)));
  const resetZoom = () => setZoom(1);

  // Pinch helpers
  const getTouchDistance = (touches) => {
    const [a, b] = [touches[0], touches[1]];
    const dx = a.clientX - b.clientX;
    const dy = a.clientY - b.clientY;
    return Math.hypot(dx, dy);
  };

  const handleContainerTouchStart = (e) => {
    if (e.touches && e.touches.length === 2) {
      e.preventDefault();
      isPinchingRef.current = true;
      pinchStartDistanceRef.current = getTouchDistance(e.touches);
      pinchStartZoomRef.current = zoom;
    }
  };

  const handleContainerTouchMove = (e) => {
    if (isPinchingRef.current && e.touches && e.touches.length === 2) {
      e.preventDefault();
      const currentDist = getTouchDistance(e.touches);
      const startDist = pinchStartDistanceRef.current || currentDist;
      if (startDist > 0) {
        const scaleFactor = currentDist / startDist;
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(pinchStartZoomRef.current * scaleFactor).toFixed(3)));
        setZoom(nextZoom);
      }
    }
  };

  const handleContainerTouchEnd = () => {
    if (isPinchingRef.current) {
      isPinchingRef.current = false;
      pinchStartDistanceRef.current = null;
    }
  };

  const handleWheelZoom = (e) => {
    // Allow ctrl/cmd + wheel (trackpad pinch) to zoom
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY;
      if (delta > 0) zoomOut(); else zoomIn();
    }
  };

  // Debug: Add a test button to manually trigger the process
  const testStatusIndicators = () => {
    console.log('🧪 Testing status indicators...');
    setIsProcessingOCR(true);
    setTimeout(() => {
      setIsProcessingOCR(false);
      setIsProcessingAnalysis(true);
      setTimeout(() => {
        setIsProcessingAnalysis(false);
        setIsPlayingAudio(true);
        setTimeout(() => {
          setIsPlayingAudio(false);
        }, 3000);
      }, 2000);
    }, 2000);
  };

  // Set page width on client side
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const updateWidth = () => {
        // Make PDF take up most of the viewport width
        setPageWidth(Math.min(1000, window.innerWidth * 0.85));
      };
      updateWidth();
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
  }, []);

  const onDrop = useCallback((acceptedFiles) => {
    const pdfFiles = acceptedFiles.filter(file => file.type === 'application/pdf');
    
    pdfFiles.forEach(file => {
      const fileWithId = {
        id: Date.now() + Math.random(),
        file,
        name: file.name,
        size: file.size,
        uploadDate: new Date().toLocaleDateString(),
        url: URL.createObjectURL(file)
      };
      
      setUploadedFiles(prev => [...prev, fileWithId]);
      
      // Auto-select the first uploaded file
      if (!selectedFile) {
        setSelectedFile(fileWithId);
      }
    });
    
    setShowFileDrawer(false);
  }, [selectedFile]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf']
    },
    multiple: true,
    noClick: true
  });

  const onDocumentLoadSuccess = ({ numPages }) => {
    setNumPages(numPages);
    setPageNumber(1);
  };

  const onPageLoadSuccess = (page) => {
    const viewport = page.getViewport({ scale: 1 });
    const scale = pageWidth / viewport.width;
    setPageHeight(viewport.height * scale);
  };

  const removeFile = (fileId) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== fileId));
    if (selectedFile && selectedFile.id === fileId) {
      const remainingFiles = uploadedFiles.filter(f => f.id !== fileId);
      setSelectedFile(remainingFiles.length > 0 ? remainingFiles[0] : null);
    }
  };

  const viewFile = (file) => {
    setSelectedFile(file);
    setShowFileDrawer(false);
    setPageNumber(1);
    setFileDrawings({}); // Clear drawings when switching files
  };

  const handleAddFiles = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (event) => {
    const files = Array.from(event.target.files);
    onDrop(files);
  };

  // Helper to attach handlers and play the current audioRef src
  const playCurrentAudio = async () => {
    if (!audioRef.current) return;
    // Set handlers each time
    audioRef.current.onended = () => {
      setIsPlayingAudio(false);
      if (audioRef.current?.src?.startsWith('blob:')) {
        try { URL.revokeObjectURL(audioRef.current.src); } catch {}
      }
    };
    audioRef.current.onerror = () => {
      setIsPlayingAudio(false);
      if (audioRef.current?.src?.startsWith('blob:')) {
        try { URL.revokeObjectURL(audioRef.current.src); } catch {}
      }
      setShowTapToPlay(true);
    };

    try {
      await audioRef.current.play();
      setIsPlayingAudio(true);
      setShowTapToPlay(false);
      setPendingAudioUrl(null);
    } catch (e) {
      // Autoplay likely blocked
      setShowTapToPlay(true);
    }
  };

  // One-time user gesture to unlock audio playback on mobile/iOS
  const enableAudio = async () => {
    setAudioUnlocked(true);
    if (pendingAudioUrl && audioRef.current) {
      audioRef.current.src = pendingAudioUrl;
      audioRef.current.load();
      try {
        await audioRef.current.play();
        setIsPlayingAudio(true);
        setShowTapToPlay(false);
        setPendingAudioUrl(null);
      } catch (e) {
        console.warn('Enable audio: play blocked', e);
        setShowTapToPlay(true);
      }
    }
  };

  // Wait for the PDF canvas to render
  const waitForPdfCanvasReady = useCallback(async (timeoutMs = 3000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const canvas = pdfPageRef.current?.querySelector('canvas');
      if (canvas) return true;
      await new Promise(r => setTimeout(r, 100));
    }
    return false;
  }, []);

  // Function to analyze OCR result with Gemini and get audio feedback
  const analyzeOCRResult = useCallback(async (ocrData, prevContext = '') => {
    if (!ocrData && !prevContext) {
      console.log('ℹ️ Nothing to analyze');
      return;
    }

    try {
      setIsProcessingAnalysis(true);
      console.log('🧠 Analyzing OCR + voice context with Gemini...');

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const formData = new FormData();
      const mathpixText = (ocrData && (ocrData.latex || ocrData.text)) ? (ocrData.latex || ocrData.text) : '';
      formData.append('mathpix_text', mathpixText);
      formData.append('prev_context', prevContext || '');
      if (sessionId) formData.append('session_id', sessionId);

      const response = await fetch(`${apiUrl}/api/analyze`, { method: 'POST', body: formData });
      console.log('📥 Analysis response status:', response.status);

      if (response.ok) {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('audio')) {
          const sessionIdHeader = response.headers.get('session-id');
          const analysisJsonHeader = response.headers.get('analysis-json');
          if (sessionIdHeader) setSessionId(sessionIdHeader);
          if (analysisJsonHeader) {
            try { setAnalysisResult(JSON.parse(analysisJsonHeader)); } catch {}
          }
          const audioBlob = await response.blob();
          if (audioBlob.size > 0) {
            const audioUrl = URL.createObjectURL(audioBlob);
            if (!audioUnlocked) { setPendingAudioUrl(audioUrl); setShowTapToPlay(true); return; }
            audioRef.current.src = audioUrl; audioRef.current.load(); await playCurrentAudio();
          }
        } else {
          const result = await response.json();
          console.log('✅ Analysis result (no audio):', result);
          if (result.session_id) setSessionId(result.session_id);
          if (result.analysis) setAnalysisResult(result.analysis);
        }
      } else {
        console.error('❌ Failed to analyze OCR result:', await response.text());
      }
    } catch (error) {
      console.error('❌ Error analyzing OCR result:', error);
    } finally {
      setIsProcessingAnalysis(false);
    }
  }, [sessionId, audioUnlocked, playCurrentAudio]);

  // OCR capture only (no analyze) used when voice starts
  const captureOcrOnly = useCallback(async () => {
    if (!selectedFile) {
      console.warn('ℹ️ captureOcrOnly: No PDF selected');
      return null;
    }
    if (!pdfPageRef.current || !pdfPageRef.current.querySelector('canvas')) {
      console.log('⏳ captureOcrOnly: waiting for PDF canvas...');
      const ready = await waitForPdfCanvasReady(3000);
      if (!ready) {
        console.warn('⚠️ captureOcrOnly: PDF canvas not ready');
        return null;
      }
    }

    try {
      setIsProcessingOCR(true);
      // small delay to ensure drawings rendered
      await new Promise(r => setTimeout(r, 200));

      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = effectiveWidth;
      tempCanvas.height = effectiveHeight;
      const tempCtx = tempCanvas.getContext('2d');

      const pdfCanvas = pdfPageRef.current.querySelector('canvas');
      if (pdfCanvas) tempCtx.drawImage(pdfCanvas, 0, 0, effectiveWidth, effectiveHeight);
      if (drawingCanvasRef.current) {
        const drawingCanvas = drawingCanvasRef.current.getCanvas();
        if (drawingCanvas) tempCtx.drawImage(drawingCanvas, 0, 0, effectiveWidth, effectiveHeight);
      }

      const blob = await new Promise(resolve => tempCanvas.toBlob(resolve, 'image/png', 1.0));
      const formData = new FormData();
      formData.append('image', blob, 'screenshot.png');

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const resp = await fetch(`${apiUrl}/api/ocr`, { method: 'POST', body: formData });
      console.log('📥 captureOcrOnly OCR status:', resp.status);
      if (!resp.ok) return null;
      const data = await resp.json();
      setOcrResult(data);
      return data;
    } catch (e) {
      console.error('captureOcrOnly failed', e);
      return null;
    } finally {
      setIsProcessingOCR(false);
    }
  }, [selectedFile, pdfPageRef, effectiveWidth, effectiveHeight, drawingCanvasRef, waitForPdfCanvasReady]);

  // Start speech recognition
  const startListening = useCallback(() => {
    try {
      const SpeechRecognition = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
      if (!SpeechRecognition) {
        alert('Speech recognition is not supported in this browser. Please use Chrome or Safari on iOS.');
        return;
      }
      if (isListening) return;
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = true;

      let finalText = '';
      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalText += res[0].transcript + ' ';
          } else {
            interim += res[0].transcript;
          }
        }
        setSpeechTranscript((finalText + ' ' + interim).trim());
      };
      recognition.onerror = (e) => {
        console.warn('Speech error', e);
      };
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        const transcript = (speechTranscript || finalText || '').trim();
        (async () => {
          let ocrData = null;
          try {
            if (pendingOcrPromiseRef.current) {
              ocrData = await pendingOcrPromiseRef.current;
            }
          } catch (e) {
            console.warn('Pending OCR failed', e);
          } finally {
            pendingOcrPromiseRef.current = null;
          }
          await analyzeOCRResult(ocrData, transcript);
        })();
      };

      recognitionRef.current = recognition;
      setSpeechTranscript('');
      setIsListening(true);
      recognition.start();

      // kick off OCR capture immediately on talk start
      pendingOcrPromiseRef.current = captureOcrOnly();
    } catch (e) {
      console.error('Failed to start listening', e);
    }
  }, [isListening, speechTranscript, captureOcrOnly, analyzeOCRResult]);

  // Stop speech recognition
  const stopListening = useCallback(() => {
    try {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    } catch (e) {
      console.error('Failed to stop listening', e);
    }
  }, []);

  // Function to capture PDF page with drawings and send to backend
  const captureAndUploadScreenshot = useCallback(async (prevContext = '') => {
    console.log('📸 captureAndUploadScreenshot called! prevContext:', prevContext);

    // If no PDF selected at all, analyze voice-only
    if (!selectedFile) {
      console.warn('ℹ️ No PDF selected; analyzing voice context only');
      await analyzeOCRResult(null, prevContext);
      return;
    }

    // If PDF selected but not ready, wait briefly for canvas
    if (!pdfPageRef.current || !pdfPageRef.current.querySelector('canvas')) {
      console.log('⏳ Waiting for PDF canvas to render...');
      const ready = await waitForPdfCanvasReady(3000);
      if (!ready) {
        console.warn('⚠️ PDF canvas not ready; analyzing voice context only');
        await analyzeOCRResult(null, prevContext);
        return;
      }
    }

    try {
      setIsProcessingOCR(true);
      console.log('✨ Capturing screenshot for OCR...');

      // Wait a bit to ensure all drawings are fully rendered
      await new Promise(resolve => setTimeout(resolve, 500));

      // Create a temporary canvas to combine PDF and drawings (use effective size)
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = effectiveWidth;
      tempCanvas.height = effectiveHeight;
      const tempCtx = tempCanvas.getContext('2d');

      console.log('Canvas size:', effectiveWidth, 'x', effectiveHeight);

      // Step 1: Draw the PDF page
      const pdfCanvas = pdfPageRef.current.querySelector('canvas');
      if (pdfCanvas) {
        console.log('✅ PDF canvas found, size:', pdfCanvas.width, 'x', pdfCanvas.height);
        tempCtx.drawImage(pdfCanvas, 0, 0, effectiveWidth, effectiveHeight);
      } else {
        console.warn('⚠️ No PDF canvas found');
      }

      // Step 2: Draw the annotations on top if they exist
      if (isDrawingMode && drawingCanvasRef.current) {
        const drawingCanvas = drawingCanvasRef.current.getCanvas();
        if (drawingCanvas) {
          console.log('✅ Drawing canvas found, size:', drawingCanvas.width, 'x', drawingCanvas.height);
          console.log('Drawing canvas has content:', drawingCanvas.toDataURL().length > 1000);
          tempCtx.drawImage(drawingCanvas, 0, 0, effectiveWidth, effectiveHeight);
        } else {
          console.warn('⚠️ No drawing canvas found via ref');
        }
      } else {
        console.log('ℹ️ Drawing mode not active or no ref');
      }

      // Convert to blob
      console.log('🔄 Converting canvas to blob...');
      const blob = await new Promise(resolve => tempCanvas.toBlob(resolve, 'image/png', 1.0));
      console.log('✅ Blob created, size:', blob.size, 'bytes');
      
      // Debug: Show the combined image
      // const debugUrl = URL.createObjectURL(blob);
      // console.log('🔍 Debug image URL:', debugUrl);
      // window.open(debugUrl); // Opens to show what's being sent
      
      // Create FormData and send to backend
      const formData = new FormData();
      formData.append('image', blob, 'screenshot.png');

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      console.log(`📤 Sending to backend at ${apiUrl}/api/ocr ...`);
      
      const response = await fetch(`${apiUrl}/api/ocr`, {
        method: 'POST',
        body: formData,
      });

      console.log('📥 Response status:', response.status);

      let ocrData = null;
      if (response.ok) {
        ocrData = await response.json();
        console.log('✅ OCR Result received:', ocrData);
        
        // Check if there's an error in the response
        if (ocrData.error) {
          console.error('⚠️ Mathpix error:', ocrData.error);
        }
        
        // Check if we got any actual content
        if (!ocrData.text && !ocrData.latex) {
          console.warn('⚠️ No text or LaTeX detected in image');
        }
        
        setOcrResult(ocrData);
      } else {
        console.warn('⚠️ OCR failed, proceeding with voice context only');
      }

      await analyzeOCRResult(ocrData, prevContext);
    } catch (error) {
      console.error('❌ Error capturing/uploading screenshot:', error);
    } finally {
      setIsProcessingOCR(false);
      console.log('✅ Processing complete');
    }
  }, [selectedFile, pdfPageRef, effectiveWidth, effectiveHeight, isDrawingMode, drawingCanvasRef, analyzeOCRResult, waitForPdfCanvasReady]);

  // Debounce function to trigger screenshot 5 seconds after drawing stops
  const handleDrawingChange = useCallback(() => {
    console.log('🎨 Drawing detected! Starting 5-second timer...');
    
    // Clear existing timer
    if (screenshotTimerRef.current) {
      clearTimeout(screenshotTimerRef.current);
      console.log('⏰ Cleared previous timer');
    }

    // Set new timer for 5 seconds
    screenshotTimerRef.current = setTimeout(() => {
      console.log('✅ 5 seconds of inactivity detected, capturing screenshot...');
      captureAndUploadScreenshot();
    }, 5000);
  }, [captureAndUploadScreenshot]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (screenshotTimerRef.current) {
        clearTimeout(screenshotTimerRef.current);
      }
    };
  }, []);

  const handleExportPDF = async () => {
    setShowExportModal(true);
  };

  const exportCurrentPage = async () => {
    if (!selectedFile || !pdfPageRef.current) return;

    try {
      const jsPDF = (await import('jspdf')).default;
      
      const pdf = new jsPDF({
        orientation: pageWidth > pageHeight ? 'landscape' : 'portrait',
        unit: 'px',
        format: [pageWidth, pageHeight]
      });

      // Get the PDF page as canvas
      const pdfCanvas = pdfPageRef.current.querySelector('canvas');
      if (pdfCanvas) {
        const pdfImageData = pdfCanvas.toDataURL('image/png');
        pdf.addImage(pdfImageData, 'PNG', 0, 0, pageWidth, pageHeight);
      }

      // Get the drawing for current page
      if (fileDrawings[selectedFile.id] && fileDrawings[selectedFile.id][pageNumber]) {
        pdf.addImage(fileDrawings[selectedFile.id][pageNumber], 'PNG', 0, 0, pageWidth, pageHeight);
      }

      // Save the PDF
      const fileName = selectedFile.name.replace('.pdf', `_page${pageNumber}_annotated.pdf`);
      pdf.save(fileName);
      setShowExportModal(false);
    } catch (error) {
      console.error('Error exporting PDF:', error);
      alert('Failed to export PDF. Please try again.');
    }
  };

  const exportAllPages = async () => {
    if (!selectedFile) return;

    try {
      const jsPDF = (await import('jspdf')).default;
      const pdfjsLib = await import('pdfjs-dist');
      
      // Load the PDF document
      const loadingTask = pdfjsLib.getDocument(selectedFile.url);
      const pdfDoc = await loadingTask.promise;
      
      const pdf = new jsPDF({
        orientation: pageWidth > pageHeight ? 'landscape' : 'portrait',
        unit: 'px',
        format: [pageWidth, pageHeight]
      });

      // Render each page
      for (let i = 1; i <= numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: pageWidth / page.getViewport({ scale: 1 }).width });
        
        // Create a canvas for this page
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        await page.render({
          canvasContext: context,
          viewport: viewport
        }).promise;

        const pageImageData = canvas.toDataURL('image/png');
        
        if (i > 1) {
          pdf.addPage();
        }
        
        pdf.addImage(pageImageData, 'PNG', 0, 0, viewport.width, viewport.height);
        
        // Add drawing for this page if it exists
        if (fileDrawings[selectedFile.id] && fileDrawings[selectedFile.id][i]) {
          pdf.addImage(fileDrawings[selectedFile.id][i], 'PNG', 0, 0, viewport.width, viewport.height);
        }
      }

      // Save the PDF
      const fileName = selectedFile.name.replace('.pdf', '_all_pages_annotated.pdf');
      pdf.save(fileName);
      setShowExportModal(false);
    } catch (error) {
      console.error('Error exporting all pages:', error);
      alert('Failed to export all pages. Please try again.');
    }
  };

  return (
    <div {...getRootProps()} className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 flex flex-col relative overflow-hidden">
      {/* Animated background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 right-20 w-96 h-96 bg-purple-300 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob"></div>
        <div className="absolute bottom-20 left-20 w-96 h-96 bg-indigo-300 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-2000"></div>
      </div>

      {/* Hidden, DOM-attached audio element for mobile/iOS (not display:none) */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        style={{ position: 'fixed', left: '-9999px', width: 0, height: 0, opacity: 0, pointerEvents: 'none' }}
      />

      {/* Top Navigation Bar - Enhanced - Pill-shaped and centered */}
      <div className="sticky top-[64px] z-40 px-4 py-3">
        <div className="max-w-fit mx-auto bg-white/90 backdrop-blur-lg border border-gray-200/50 rounded-full px-6 py-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            {/* Left side - File info and status */}
            <div className="flex items-center space-x-3">
              {selectedFile && (
                <div className="flex items-center space-x-2">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center shadow-md">
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-900 max-w-[150px] truncate">
                      {selectedFile.name}
                    </p>
                  </div>
                </div>
              )}
              
              {/* Status Indicators */}
              {(isProcessingOCR || isProcessingAnalysis) && (
                <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-indigo-50 rounded-full border border-indigo-200">
                  <div className="animate-spin rounded-full h-3 w-3 border-2 border-indigo-600 border-t-transparent"></div>
                  <span className="text-xs font-medium text-indigo-700">
                    {isProcessingOCR ? 'Reading' : 'Analyzing'}
                  </span>
                </div>
              )}
              {isPlayingAudio && (
                <div className="flex items-center space-x-1.5 px-2.5 py-1 bg-green-50 rounded-full border border-green-200">
                  <div className="w-2 h-2 bg-green-600 rounded-full animate-pulse"></div>
                  <span className="text-xs font-medium text-green-700">Playing</span>
                </div>
              )}
              {!audioUnlocked && (
                <button onClick={enableAudio} className="px-2.5 py-1 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-white text-xs font-medium rounded-full shadow-sm transition-all">
                  🔊
                </button>
              )}
            </div>

            {/* Right side - Controls */}
            <div className="flex items-center space-x-2">
              {/* Drawing Mode Toggle */}
              {selectedFile && (
                <button
                  onClick={() => setIsDrawingMode(!isDrawingMode)}
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full font-medium text-xs transition-all duration-200 ${
                    isDrawingMode 
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md' 
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  <span>{isDrawingMode ? 'Drawing' : 'Draw'}</span>
                </button>
              )}

              {/* Export Button */}
              {selectedFile && (
                <button
                  onClick={handleExportPDF}
                  className="flex items-center space-x-1.5 bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white px-3 py-1.5 rounded-full transition-all duration-200 shadow-md font-medium text-xs"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  <span>Export</span>
                </button>
              )}

              {/* Page Navigation */}
              {numPages && (
                <div className="flex items-center space-x-1.5 bg-gray-100 rounded-full px-2.5 py-1.5">
                  <button
                    onClick={() => setPageNumber(Math.max(1, pageNumber - 1))}
                    disabled={pageNumber <= 1}
                    className="p-0.5 rounded-full hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed text-gray-700 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  
                  <span className="text-xs font-semibold text-gray-900 min-w-[45px] text-center">
                    {pageNumber}/{numPages}
                  </span>
                  
                  <button
                    onClick={() => setPageNumber(Math.min(numPages, pageNumber + 1))}
                    disabled={pageNumber >= numPages}
                    className="p-0.5 rounded-full hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed text-gray-700 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              )}

              {/* Zoom Controls */}
              <div className="flex items-center bg-gray-100 rounded-full px-2 py-1 space-x-0.5">
                <button
                  onClick={zoomOut}
                  className="px-1.5 py-0.5 rounded-full hover:bg-gray-200 transition-colors text-gray-800 font-bold text-sm"
                  title="Zoom out"
                >
                  −
                </button>
                <span className="text-xs font-semibold text-gray-900 w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={zoomIn}
                  className="px-1.5 py-0.5 rounded-full hover:bg-gray-200 transition-colors text-gray-800 font-bold text-sm"
                  title="Zoom in"
                >
                  +
                </button>
              </div>

              {/* Voice Control */}
              <button
                onClick={isListening ? stopListening : startListening}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full font-medium text-xs transition-all duration-200 ${
                  isListening 
                    ? 'bg-gradient-to-r from-red-500 to-pink-500 text-white shadow-md animate-pulse' 
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
                <span>{isListening ? 'Stop' : 'Talk'}</span>
              </button>

              {/* Files Button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowFileDrawer(!showFileDrawer);
                }}
                className="flex items-center space-x-1.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-3 py-1.5 rounded-full transition-all duration-200 shadow-md font-medium text-xs"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span>Files ({uploadedFiles.length})</span>
              </button>

              {/* Add PDF Button */}
              <button
                onClick={handleAddFiles}
                className="flex items-center space-x-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-full transition-all duration-200 font-medium text-xs shadow-sm"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Add PDF</span>
              </button>
            </div>
          </div>
        </div>
        
        {/* Transcript Display - Also pill-shaped */}
        {speechTranscript && !isListening && (
          <div className="max-w-2xl mx-auto mt-2 px-4 py-2 bg-indigo-50/90 backdrop-blur-sm border border-indigo-200 rounded-full">
            <p className="text-xs text-indigo-600 font-medium">
              <span className="font-semibold">You asked:</span> {speechTranscript}
            </p>
          </div>
        )}
      </div>

      {/* File Drawer - Enhanced */}
      {showFileDrawer && (
        <div className="bg-white/90 backdrop-blur-lg border-b border-gray-200/50 px-4 py-4 shadow-lg">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-gray-900">Your Files</h3>
              <button
                onClick={() => setShowFileDrawer(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {uploadedFiles.length === 0 ? (
              <div className="text-center py-8">
                <svg className="w-16 h-16 text-gray-300 mx-auto mb-3" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z" />
                </svg>
                <p className="text-sm text-gray-500">No files uploaded yet</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {uploadedFiles.map((file) => (
                  <div 
                    key={file.id}
                    onClick={() => viewFile(file)}
                    className={`group flex items-center space-x-3 p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
                      selectedFile?.id === file.id 
                        ? 'border-indigo-500 bg-gradient-to-br from-indigo-50 to-purple-50 shadow-md' 
                        : 'border-gray-200 bg-white hover:border-indigo-300 hover:shadow-lg'
                    }`}
                  >
                    <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center ${
                      selectedFile?.id === file.id 
                        ? 'bg-gradient-to-br from-indigo-500 to-purple-500' 
                        : 'bg-gradient-to-br from-red-400 to-pink-400'
                    } shadow-lg`}>
                      <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z" />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{file.name}</p>
                      <p className="text-xs text-gray-500">
                        {(file.size / (1024 * 1024)).toFixed(1)} MB • {file.uploadDate}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(file.id);
                      }}
                      className="flex-shrink-0 p-2 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main PDF Viewer Area - Enhanced */}
      <div className="flex-1 overflow-auto py-8">
        <div className="flex items-start justify-center min-h-full px-4">
          {selectedFile ? (
            <div className="relative">
              {/* PDF Canvas with Drawing Overlay */}
              <div
                ref={pdfPageRef}
                className="relative bg-white shadow-2xl rounded-2xl overflow-hidden border-4 border-white"
                style={{ touchAction: 'none' }}
                onTouchStart={handleContainerTouchStart}
                onTouchMove={handleContainerTouchMove}
                onTouchEnd={handleContainerTouchEnd}
                onWheel={handleWheelZoom}
              >
                <Document
                  file={selectedFile.url}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={
                    <div className="flex items-center justify-center p-16">
                      <div className="text-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-600 border-t-transparent mx-auto mb-4"></div>
                        <div className="text-gray-600 font-medium">Loading PDF...</div>
                      </div>
                    </div>
                  }
                  error={
                    <div className="flex items-center justify-center p-16">
                      <div className="text-center">
                        <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                          <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
                          </svg>
                        </div>
                        <div className="text-red-600 font-semibold mb-1">Error loading PDF</div>
                        <div className="text-gray-500 text-sm">Please try uploading again</div>
                      </div>
                    </div>
                  }
                >
                  <Page 
                    pageNumber={pageNumber}
                    width={effectiveWidth}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                    onLoadSuccess={onPageLoadSuccess}
                  />
                </Document>
                
                {/* Drawing Canvas Overlay */}
                <div className="drawing-canvas absolute inset-0 pointer-events-auto">
                  <DrawingCanvas 
                    key={`page-${pageNumber}`}
                    width={effectiveWidth} 
                    height={effectiveHeight}
                    ref={drawingCanvasRef}
                    isVisible={true}
                    drawingEnabled={isDrawingMode}
                    pageNumber={pageNumber}
                    initialDrawing={fileDrawings[selectedFile.id]?.[pageNumber]}
                    onDrawingChange={(drawingData) => {
                      setFileDrawings(prev => ({
                        ...prev,
                        [selectedFile.id]: {
                          ...prev[selectedFile.id],
                          [pageNumber]: drawingData
                        }
                      }));
                      handleDrawingChange();
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center max-w-lg mx-auto my-auto">
              <div className="mb-8 bg-white/80 backdrop-blur-sm rounded-3xl p-12 shadow-xl border border-gray-200">
                <div className="w-24 h-24 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg">
                  <svg className="w-12 h-12 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z" />
                  </svg>
                </div>
                <h3 className="text-2xl font-bold text-gray-900 mb-3">No PDF Selected</h3>
                <p className="text-gray-600 mb-8 leading-relaxed">
                  Upload a PDF to start annotating and get AI-powered feedback on your work
                </p>
                
                <button
                  onClick={handleAddFiles}
                  className="group inline-flex items-center space-x-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-8 py-4 rounded-xl transition-all duration-200 shadow-lg shadow-indigo-200 font-semibold transform hover:-translate-y-0.5"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  <span>Upload Your First PDF</span>
                  <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </button>
                
                <p className="mt-6 text-sm text-gray-500">or drag and drop a file anywhere</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl p-6 max-w-md w-full mx-4">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Export PDF</h2>
            <p className="text-gray-600 mb-6">
              Choose which pages you want to export with your annotations.
            </p>

            <div className="space-y-3">
              {/* Export Current Page */}
              <button
                onClick={exportCurrentPage}
                className="w-full flex items-center justify-between p-4 border-2 border-gray-300 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 transition-all group"
              >
                <div className="flex items-center space-x-3">
                  <div className="bg-indigo-100 group-hover:bg-indigo-200 rounded-lg p-2 transition-colors">
                    <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div className="text-left">
                    <div className="font-semibold text-gray-900">Current Page Only</div>
                    <div className="text-sm text-gray-500">Export page {pageNumber} of {numPages}</div>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-400 group-hover:text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>

              {/* Export All Pages */}
              <button
                onClick={exportAllPages}
                className="w-full flex items-center justify-between p-4 border-2 border-gray-300 rounded-lg hover:border-green-500 hover:bg-green-50 transition-all group"
              >
                <div className="flex items-center space-x-3">
                  <div className="bg-green-100 group-hover:bg-green-200 rounded-lg p-2 transition-colors">
                    <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                    </svg>
                  </div>
                  <div className="text-left">
                    <div className="font-semibold text-gray-900">All Pages</div>
                    <div className="text-sm text-gray-500">Export all {numPages} pages</div>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-400 group-hover:text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            {/* Cancel Button */}
            <button
              onClick={() => setShowExportModal(false)}
              className="w-full mt-4 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Drag overlay */}
      {isDragActive && (
        <div className="fixed inset-0 bg-indigo-600 bg-opacity-90 flex items-center justify-center z-50">
          <div className="text-center text-white">
            <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-xl font-medium">Drop your PDF files here</p>
          </div>
        </div>
      )}

      {/* Tap-to-play fallback when autoplay is blocked */}
      {showTapToPlay && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
          <button
            onClick={async () => {
              if (!pendingAudioUrl || !audioRef.current) return;
              try {
                audioRef.current.src = pendingAudioUrl;
                audioRef.current.load();
                await audioRef.current.play();
                setIsPlayingAudio(true);
                setShowTapToPlay(false);
                setPendingAudioUrl(null);
              } catch (e) {
                console.warn('Tap to play: play blocked', e);
                setShowTapToPlay(true);
              }
            }}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg"
          >
            Tap to play feedback
          </button>
        </div>
      )}

      {/* Analysis Result Panel */}
      {analysisResult && (
        <div className="fixed bottom-4 left-4 bg-white rounded-lg shadow-2xl border-2 border-purple-200 p-4 max-w-md z-50">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
              <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
              <span>AI Feedback</span>
            </h3>
            <button
              onClick={() => setAnalysisResult(null)}
              className="p-1 rounded-full hover:bg-gray-200 text-gray-400 hover:text-gray-600"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="space-y-3 max-h-64 overflow-y-auto">
            <div className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded-full ${
                analysisResult.needs_feedback ? 'bg-orange-500' : 'bg-green-500'
              }`}></div>
              <span className="text-sm font-medium text-gray-700">
                {analysisResult.needs_feedback ? 'Needs Improvement' : 'Looking Good!'}
              </span>
            </div>
            
            {analysisResult.student_error && (
              <div className="bg-orange-50 rounded p-3">
                <p className="text-xs font-semibold text-orange-600 mb-1">Issue Found:</p>
                <p className="text-sm text-orange-900">{analysisResult.student_error}</p>
              </div>
            )}
            
            {analysisResult.elevenlabs_script && (
              <div className="bg-purple-50 rounded p-3">
                <p className="text-xs font-semibold text-purple-600 mb-1">AI Guidance:</p>
                <p className="text-sm text-purple-900">{analysisResult.elevenlabs_script}</p>
              </div>
            )}
            
            {analysisResult.correction && (
              <div className="bg-blue-50 rounded p-3">
                <p className="text-xs font-semibold text-blue-600 mb-1">Correction:</p>
                <p className="text-sm text-blue-900">{analysisResult.correction}</p>
              </div>
            )}
            
            {analysisResult.ocr_error && analysisResult.ocr_error !== 'none' && (
              <div className="bg-yellow-50 rounded p-3">
                <p className="text-xs font-semibold text-yellow-600 mb-1">OCR Note:</p>
                <p className="text-sm text-yellow-900">
                  {analysisResult.ocr_error === 'likely_error' ? 'There may be a reading error in the detected text' : 'The text detection is unclear'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}