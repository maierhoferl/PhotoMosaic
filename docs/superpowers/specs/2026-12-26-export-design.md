# More file types for the saved mosaic

**Intent:** Let people save the mosaic in the file type they need, above all PDF, without a second program.

**Goals**
- A "File type" choice right above "Save mosaic": JPEG (default), PNG, WebP, PDF in original size, PDF poster on A4 sheets.
- PDF original size: one page, exactly as large as the chosen format, with the JPEG embedded.
- PDF poster: the mosaic in original size spread over A4 sheets for printers at home, with margin, overlap and crop marks. The picture is stored only once in the file.
- PNG carries the dpi, so the print size is right.
- WebP is only offered where the browser can write it.
- "Keep pictures on this device" remembers the choice. All 11 languages.

**Non-goals:** TIFF (browsers can't write it), SVG (the mosaic consists of photos), CMYK, selectable text in the PDF.

**Constraints:** No build, no downloads (CSP blocks them). The canvas is too large to hold a second copy.

**Approaches**
1. Write the PDF ourselves in `pdf.js`. **Chosen:** a JPEG can be embedded as it is, no dependency.
2. Ship jsPDF: a lot of code for one picture per page.
3. Print dialog, "Save as PDF": page size is unreliable and differs per browser.

**Left to the builder:** margin and overlap widths, sheet orientation, wording.
