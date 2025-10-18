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
  const [pageDrawings, setPageDrawings] = useState({}); // Store drawings per page
  const fileInputRef = useRef(null);
  const pdfPageRef = useRef(null);
  const drawingCanvasRef = useRef(null);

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
    setPageDrawings({}); // Clear drawings when switching files
  };

  const handleAddFiles = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (event) => {
    const files = Array.from(event.target.files);
    onDrop(files);
  };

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
      if (pageDrawings[pageNumber]) {
        pdf.addImage(pageDrawings[pageNumber], 'PNG', 0, 0, pageWidth, pageHeight);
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
        if (pageDrawings[i]) {
          pdf.addImage(pageDrawings[i], 'PNG', 0, 0, viewport.width, viewport.height);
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
    <div {...getRootProps()} className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Navigation Bar - Made Sticky */}
      <div className="sticky top-16 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shadow-sm z-40">
        <div className="flex items-center space-x-4">
          <h1 className="text-lg font-semibold text-gray-800">
            {selectedFile ? selectedFile.name : 'PDF Workspace'}
          </h1>
        </div>

        <div className="flex items-center space-x-3">
          {/* Drawing Mode Toggle */}
          {selectedFile && (
            <button
              onClick={() => setIsDrawingMode(!isDrawingMode)}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg transition-colors ${
                isDrawingMode 
                  ? 'bg-indigo-600 text-white' 
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
              <span className="text-sm font-medium">{isDrawingMode ? 'Drawing' : 'Draw'}</span>
            </button>
          )}

          {/* Export Button */}
          {selectedFile && (
            <button
              onClick={handleExportPDF}
              className="flex items-center space-x-2 bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span className="text-sm font-medium">Export</span>
            </button>
          )}

          {/* Page Navigation */}
          {numPages && (
            <div className="flex items-center space-x-2 bg-gray-100 rounded-lg px-3 py-1">
              <button
                onClick={() => setPageNumber(Math.max(1, pageNumber - 1))}
                disabled={pageNumber <= 1}
                className="p-1 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed text-gray-700"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              
              <span className="text-sm font-medium text-gray-900 min-w-[60px] text-center">
                {pageNumber} / {numPages}
              </span>
              
              <button
                onClick={() => setPageNumber(Math.min(numPages, pageNumber + 1))}
                disabled={pageNumber >= numPages}
                className="p-1 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed text-gray-700"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          )}

          {/* Files Button */}
          <button
            onClick={() => setShowFileDrawer(!showFileDrawer)}
            className="flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-sm font-medium text-white">Files ({uploadedFiles.length})</span>
          </button>

          {/* Add PDF Button */}
          <button
            onClick={handleAddFiles}
            className="flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            <span className="text-sm font-medium">Add PDF</span>
          </button>
        </div>
      </div>

      {/* File Drawer */}
      {showFileDrawer && (
        <div className="bg-white border-b border-gray-200 px-4 py-3 shadow-sm">
          <div className="max-w-4xl mx-auto">
            <h3 className="text-sm font-medium text-gray-700 mb-3">Recent Files</h3>
            {uploadedFiles.length === 0 ? (
              <p className="text-sm text-gray-500">No files uploaded yet</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {uploadedFiles.map((file) => (
                  <div 
                    key={file.id}
                    onClick={() => viewFile(file)}
                    className={`flex items-center space-x-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedFile?.id === file.id 
                        ? 'border-indigo-200 bg-indigo-50' 
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex-shrink-0">
                      <svg className="w-8 h-8 text-red-500" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z" />
                      </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                      <p className="text-xs text-gray-500">
                        {(file.size / (1024 * 1024)).toFixed(1)} MB • {file.uploadDate}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(file.id);
                      }}
                      className="flex-shrink-0 p-1 rounded-full hover:bg-gray-200 text-gray-400 hover:text-gray-600"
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

      {/* Main PDF Viewer Area */}
      <div className="flex-1 overflow-auto py-6">
        <div className="flex items-start justify-center min-h-full px-4">
          {selectedFile ? (
            <div className="relative">
              {/* PDF Canvas with Drawing Overlay */}
              <div ref={pdfPageRef} className="relative bg-white shadow-2xl rounded-lg overflow-hidden">
                <Document
                  file={selectedFile.url}
                  onLoadSuccess={onDocumentLoadSuccess}
                  loading={
                    <div className="flex items-center justify-center p-16">
                      <div className="text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto mb-3"></div>
                        <div className="text-gray-500">Loading PDF...</div>
                      </div>
                    </div>
                  }
                  error={
                    <div className="flex items-center justify-center p-16">
                      <div className="text-center">
                        <svg className="w-12 h-12 text-red-400 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
                        </svg>
                        <div className="text-red-500 font-medium">Error loading PDF</div>
                        <div className="text-gray-500 text-sm mt-1">Please try uploading again</div>
                      </div>
                    </div>
                  }
                >
                  <Page 
                    pageNumber={pageNumber}
                    width={pageWidth}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                    onLoadSuccess={onPageLoadSuccess}
                  />
                </Document>
                
                {/* Drawing Canvas Overlay */}
                {isDrawingMode && (
                  <div className="drawing-canvas absolute inset-0 pointer-events-auto">
                    <DrawingCanvas 
                      key={`page-${pageNumber}`}
                      width={pageWidth} 
                      height={pageHeight}
                      ref={drawingCanvasRef}
                      isVisible={isDrawingMode}
                      pageNumber={pageNumber}
                      initialDrawing={pageDrawings[pageNumber]}
                      onDrawingChange={(drawingData) => {
                        setPageDrawings(prev => ({
                          ...prev,
                          [pageNumber]: drawingData
                        }));
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center max-w-md mx-auto my-auto">
              <div className="mb-8">
                <svg className="w-20 h-20 text-gray-300 mx-auto mb-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z" />
                </svg>
                <h3 className="text-xl font-medium text-gray-700 mb-2">No PDF Selected</h3>
                <p className="text-gray-500 mb-6">
                  Upload a PDF to start taking notes and annotations
                </p>
              </div>
              
              <button
                onClick={handleAddFiles}
                className="inline-flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-lg transition-colors shadow-sm"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span className="font-medium">Upload Your First PDF</span>
              </button>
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
    </div>
  );
}