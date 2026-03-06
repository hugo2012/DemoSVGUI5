sap.ui.define(["sap/ui/core/Control"], function (Control) {
    "use strict";
    return Control.extend("com.bosch.viewbox.demosvg.controls.PdfSvgViewer", {
        metadata: {
            properties: {
                width: {
                    type: "sap.ui.core.CSSSize",
                    defaultValue: "100%"
                },
                blob: {
                    type: "object",
                    defaultValue: null
                },
                page: {
                    type: "int",
                    defaultValue: 1
                },
                scale: {
                    type: "float",
                    defaultValue: 1.0
                },
                fieldLocations: {
                    type: "object",
                    defaultValue: []
                },
                highlightField: {
                    type: "string",
                    defaultValue: ""
                }
            },
            events: {
                "documentLoaded": {}
            }
        },

        // Private variables to hold the state
        _sImageData: null,
        _viewBox: null,

        setBlob: function (oBlob) {
            this.setProperty("blob", oBlob, true); // Keep true to avoid loop
            this._sImageData = null; // Reset
            this._renderPdfToImage(); // Trigger async
            return this;
        },

        setHighlightField: function (sFieldName) {
            this.setProperty("highlightField", sFieldName, true);
            this.invalidate();
            return this;
        },

        _renderPdfToImage: async function () {
            const oBlob = this.getBlob();

            // DEBUG 1: Is the blob actually there?
            if (! oBlob) {
                console.error("Renderer aborted: Blob is null or undefined");
                return;
            }

            // DEBUG 2: Is it a real Blob or just a proxy object?
            console.log("Processing Blob of size:", oBlob.size);

            try {
                const arrayBuffer = await oBlob.arrayBuffer();

                // Ensure pdfjsLib is ready
                if (typeof pdfjsLib === "undefined") {
                    console.error("pdfjsLib is missing! Add the script to index.html");
                    return;
                }

                const loadingTask = pdfjsLib.getDocument({data: arrayBuffer});
                const pdf = await loadingTask.promise;
                const page = await pdf.getPage(this.getPage());

                // viewport must be 1.0 for mm accuracy
                const viewport = page.getViewport({scale: 1.0});

                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = viewport.height;
                canvas.width = viewport.width;

                // DEBUG 3: Rendering starting
                console.log("Rendering PDF to Canvas...");
                await page.render({canvasContext: context, viewport: viewport}).promise;

                // 4. Set the internal variables
                this._sImageData = canvas.toDataURL("image/png");
                this._viewBox = `0 0 ${
                    viewport.width
                } ${
                    viewport.height
                }`;

                console.log("Image data generated successfully. Length:", this._sImageData.length);

                this.fireDocumentLoaded();
                this.invalidate();
            } catch (e) {
                console.error("FATAL PDF ERROR:", e);
            }
        },

        renderer: {
            apiVersion: 2, // Version 2 uses specific methods like openStart/openEnd/text
            render: function (oRm, oControl) {
                oRm.openStart("div", oControl);
                oRm.style("width", oControl.getWidth());
                oRm.style("min-height", "200px");
                oRm.style("background-color", "#eeeeee");
                oRm.style("display", "flex");
                oRm.style("justify-content", "center");
                oRm.style("align-items", "center");
                oRm.openEnd();

                if (oControl._sImageData && oControl._viewBox) {
                    const aLocs = oControl.getFieldLocations() || [];
                    const sSelected = oControl.getHighlightField();

                    const toPx = (v) => {
                        if (typeof v === "string" && v.includes("mm")) {
                            return parseFloat(v.replace("mm", "")) * 2.834645;
                        }
                        return parseFloat(v) || 0;
                    };

                    oRm.unsafeHtml(`
                <svg xmlns="http://www.w3.org/2000/svg" 
                     viewBox="${
                        oControl._viewBox
                    }" 
                     style="width:100%; height:auto; box-shadow: 0 4px 10px rgba(0,0,0,0.3);">
                    <image href="${
                        oControl._sImageData
                    }" x="0" y="0" width="100%" height="100%"/>
                    ${
                        aLocs.map(loc => {
                            const isHit = (sSelected && loc.technicalName === sSelected);
                            const x = toPx(loc.x);
                            const y = toPx(loc.y);
                            const w = toPx(loc.w);
                            const h = toPx(loc.h);

                            return `<rect 
                class="pdf-viewbox-rect"
                x="${x}" y="${y}" width="${w}" height="${h}" 
                fill="${
                                isHit ? 'rgba(255, 255, 0, 0.5)' : 'rgba(0, 122, 255, 0.1)'
                            }" 
                stroke="${
                                isHit ? 'red' : '#007aff'
                            }" 
                stroke-width="${
                                isHit ? 3 : 1
                            }"
                data-tech="${
                                loc.technicalName
                            }"
                data-desc="${
                                loc.description || 'No description'
                            }"
            />`;
                        }).join("")
                    }
                </svg>
            `);
                } else { // FIX: Use oRm.text() instead of oRm.write()
                    oRm.openStart("span");
                    oRm.openEnd();
                    oRm.text("Processing PDF Content...");
                    oRm.close("span");
                } oRm.close("div");
            }
        },

        _loadAndRender: async function () {
            const oBlob = this.getBlob();
            if (! oBlob) 
                return;
            

            try {
                const arrayBuffer = await oBlob.arrayBuffer();
                // Ensure pdfjsLib is loaded in your index.html or manifest
                const loadingTask = pdfjsLib.getDocument({data: arrayBuffer});
                this._pdfDoc = await loadingTask.promise;

                const page = await this._pdfDoc.getPage(this.getPage());
                const viewport = page.getViewport({scale: this.getScale()});

                // Create hidden canvas to convert PDF to Image
                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = viewport.height;
                canvas.width = viewport.width;

                await page.render({canvasContext: context, viewport: viewport}).promise;

                // CRITICAL: Save these to internal variables (not properties) to avoid loops
                this._sImageData = canvas.toDataURL();
                this._viewBox = `0 0 ${
                    viewport.width
                } ${
                    viewport.height
                }`;

                // Now that data is ready, trigger the UI refresh
                this.invalidate();
            } catch (e) {
                console.error("PDF.js Error:", e);
            }
        },

        _processPdf: async function () {
            const oBlob = this.getBlob();
            if (! oBlob) 
                return;
            

            try {
                const arrayBuffer = await oBlob.arrayBuffer();
                const loadingTask = pdfjsLib.getDocument({data: arrayBuffer, enableXfa: true});

                this._pdfDoc = await loadingTask.promise;
                this.fireDocumentLoaded({totalPages: this._pdfDoc.numPages});

                await this._renderCurrentPage();
            } catch (e) {
                console.error("PDF Processing Error:", e);
            }
        },

        _renderCurrentPage: async function () {
            if (!this._pdfDoc) 
                return;
            

            const page = await this._pdfDoc.getPage(this.getPage());
            const viewport = page.getViewport({scale: this.getScale()});

            // Create a temporary canvas to generate the image
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({canvasContext: context, viewport: viewport}).promise;

            // Store the image data and viewport info
            this._sImageData = canvas.toDataURL();
            this._viewBox = `0 0 ${
                viewport.width
            } ${
                viewport.height
            }`;

            // Calculate annotations/rectangles
            const annotations = await page.getAnnotations();
            const aLocs = annotations.map(ann => {
                if (!ann.fieldName) 
                    return null;
                
                const rect = viewport.convertToViewportRectangle(ann.rect);
                return {
                    fieldName: ann.fieldName,
                    x: Math.min(rect[0], rect[2]),
                    y: Math.min(rect[1], rect[3]),
                    w: Math.abs(rect[2] - rect[0]),
                    h: Math.abs(rect[3] - rect[1])
                };
            }).filter(i => i !== null);

            this.setProperty("fieldLocations", aLocs, true);
            this.invalidate(); // Trigger the renderer
        },

        init: function () {
            this._sImageData = "";
            this._highlightRect = null;
            // Point to the worker file
            pdfjsLib.GlobalWorkerOptions.workerSrc = sap.ui.require.toUrl("com/bosch/viewbox/demosvg/libs/pdf.worker.min.js");

        },
        onAfterRendering: function () { /* this.getDomRef().addEventListener("click", function(event) {
            const rect = event.target.getBoundingClientRect();
            const x = event.clientX - rect.left; // x position within the element.
            const y = event.clientY - rect.top;  // y position within the element.
            
            console.log(`Mock Coord: x: ${x}, y: ${y}`);
            sap.m.MessageToast.show(`Target: x=${Math.round(x)}, y=${Math.round(y)}`);
            });  */
            const oDomRef = this.getDomRef();
            if (! oDomRef) 
                return;
            

            // 1. Create a single tooltip div if it doesn't exist
            let oTooltip = document.getElementById("pdf-svg-tooltip");
            if (! oTooltip) {
                oTooltip = document.createElement("div");
                oTooltip.id = "pdf-svg-tooltip";
                oTooltip.style.cssText = `
            position: fixed;
            display: none;
            background: #333;
            color: #fff;
            padding: 8px 12px;
            border-radius: 4px;
            font-size: 12px;
            pointer-events: none;
            z-index: 9999;
            box-shadow: 0 2px 10px rgba(0,0,0,0.5);
            font-family: Arial, sans-serif;
            line-height: 1.4;
        `;
                document.body.appendChild(oTooltip);
            }

            // 2. Attach Mouse Events to the SVG container
            oDomRef.addEventListener("mouseover", (e) => {
                if (e.target.classList.contains("pdf-viewbox-rect")) {
                    const sTech = e.target.getAttribute("data-tech");
                    const sDesc = e.target.getAttribute("data-desc");

                    oTooltip.innerHTML = `<b>Field:</b> ${sTech}<br/><b>Desc:</b> ${sDesc}`;
                    oTooltip.style.display = "block";
                }
            });

            oDomRef.addEventListener("mousemove", (e) => {
                if (oTooltip.style.display === "block") {
                    oTooltip.style.left = (e.clientX + 15) + "px"; // Offset to the right
                    oTooltip.style.top = (e.clientY + 15) + "px"; // Offset downward
                }
            });

            oDomRef.addEventListener("mouseout", (e) => {
                if (e.target.classList.contains("pdf-viewbox-rect")) {
                    oTooltip.style.display = "none";
                }
            });
        },
        // This method scans the page for all field annotations
        calculateAllFieldPositions: async function () {
            if (!this._pdfDoc) 
                return;
            


            const page = await this._pdfDoc.getPage(this.getPage());
            const viewport = page.getViewport({scale: this.getScale()});
            const annotations = await page.getAnnotations();

            const aLocations = annotations.map(ann => {
                if (!ann.fieldName) 
                    return null;
                


                // Convert PDF Points to Viewport Pixels
                const rect = viewport.convertToViewportRectangle(ann.rect);

                return {
                    fieldName: ann.fieldName,
                    x: Math.min(rect[0], rect[2]),
                    y: Math.min(rect[1], rect[3]),
                    w: Math.abs(rect[2] - rect[0]),
                    h: Math.abs(rect[3] - rect[1])
                };
            }).filter(item => item !== null);

            this.setFieldLocations(aLocations);
        },


        setPage: function (iPage) {
            this.setProperty("page", iPage, true);
            this._render();
        },


        // Function to update coordinates from Controller
        setFieldLocations: function (aLocs) {
            this.setProperty("fieldLocations", aLocs, true);
            this.invalidate();
            return this;
        },
        _render: async function () {
            const oBlob = this.getBlob();
            if (! oBlob) 
                return;
            

            try {
                const arrayBuffer = await oBlob.arrayBuffer();
                const loadingTask = pdfjsLib.getDocument({data: arrayBuffer, enableXfa: true});
                this._pdfDoc = await loadingTask.promise;

                const page = await this._pdfDoc.getPage(this.getPage());
                const viewport = page.getViewport({scale: this.getScale()});

                // 1. Generate the Image Background
                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = viewport.height;
                canvas.width = viewport.width;

                await page.render({canvasContext: context, viewport: viewport}).promise;

                this._sImageData = canvas.toDataURL();
                this._viewBox = `0 0 ${
                    viewport.width
                } ${
                    viewport.height
                }`;

                // 2. Automatically calculate positions now that viewport is ready
                const annotations = await page.getAnnotations();
                debugger;
                const aLocs = annotations.map(ann => {
                    if (!ann.fieldName) 
                        return null;
                    
                    const rect = viewport.convertToViewportRectangle(ann.rect);
                    return {
                        fieldName: ann.fieldName,
                        x: Math.min(rect[0], rect[2]),
                        y: Math.min(rect[1], rect[3]),
                        w: Math.abs(rect[2] - rect[0]),
                        h: Math.abs(rect[3] - rect[1])
                    };
                }).filter(i => i !== null);

                this.setProperty("fieldLocations", aLocs, true);
                // Update without re-rendering loop

                // 3. Finalize
                this.invalidate();
            } catch (e) {
                console.error("PDF Render Error:", e);
            }
        }

    });
});
