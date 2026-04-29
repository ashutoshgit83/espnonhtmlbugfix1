/**
 * Upload Dialog Handler for Fiori Elements V4
 * Self-contained module — no dependency on controller context
 */
sap.ui.define([
  "sap/ui/core/Fragment",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast",
  "sap/m/MessageBox",
  "sap/m/Dialog",
  "sap/m/VBox",
  "sap/m/HBox",
  "sap/m/Title",
  "sap/m/Text",
  "sap/m/Button",
  "sap/m/Table",
  "sap/m/Column",
  "sap/m/ColumnListItem",
  "sap/m/Label",
  "sap/ui/unified/FileUploader"
], function (Fragment, JSONModel, MessageToast, MessageBox,
             Dialog, VBox, HBox, Title, Text, Button, Table, Column, ColumnListItem, Label, FileUploader) {
  "use strict";

  var _dialog = null;
  var _parsedRecords = [];
  var _uploadModel = new JSONModel({ records: [], count: 0 });
  var _sheetJsLoaded = false;

  var COLUMN_MAP = {
    "Billing Month": "billingMonth", "Employee Name": "employeeName",
    "Department Group": "departmentGroup", "Chapter Lead": "chapterLead",
    "TAF Anchor": "tafAnchor", "Employee Number": "employeeNumber",
    "NT ID": "ntId", "Skillset (As per SoW JD)": "skillsetSowJd",
    "Skill": "skill", "Grade": "grade", "Emp Status": "empStatus",
    "In-Active Date": "inActiveDate", "Rate Mode": "rateMode", "Rate": "rate",
    "SRN ID": "srnId", "SOW JD ID": "sowJdId",
    "Description (As per SRN)": "descriptionSrn", "Skillet SOW JD Type": "skilletSowJdType",
    "Vendor No": "vendorNo", "Vendor Name": "vendorName", "PO Number": "poNumber",
    "PO End Date": "poEndDate", "Contract End Date": "contractEndDate",
    "Period": "period", "Billing Period": "billingPeriod", "SRN Value": "srnValue",
    "SRN Qty": "srnQty", "Absent Days": "absentDays", "Working Days": "workingDays",
    "Working Hours": "workingHours", "SRN Status": "srnStatus",
    "SRN Approved Date": "srnApprovedDate", "Invoice No": "invoiceNo",
    "Invoice Value": "invoiceValue", "Invoice Status": "invoiceStatus",
    "Invoice Approved Date": "invoiceApprovedDate",
    "Euro Conversion Rate": "euroConversionRate", "Project ID": "projectId",
    "Phase ID": "phaseId", "Capacity Utilized (%)": "capacityUtilized",
    "ESP Associate Cost Center": "espAssociateCostCenter",
    "PLW Cost Booking Status": "plwCostBookingStatus",
    "Delivery Remarks": "deliveryRemarks", "Open Points": "openPoints",
    "Estimate at Completion (EAC)": "estimateAtCompletion",
    "PLW Posting Date": "plwPostingDate"
  };

  var NUMERIC = ["rate","annualRate","srnValue","invoiceValue","euroConversionRate",
    "capacityUtilized","workingHours","estimateAtCompletion"];
  var INTEGERS = ["srnQty","absentDays","workingDays"];

  function loadSheetJS() {
    if (_sheetJsLoaded && window.XLSX && window.XLSX.read) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      // Try primary CDN
      var script = document.createElement("script");
      script.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
      script.onload = function () {
        // Verify XLSX is actually available
        setTimeout(function () {
          if (window.XLSX && window.XLSX.read) {
            _sheetJsLoaded = true;
            resolve();
          } else {
            // Try fallback CDN
            var fallback = document.createElement("script");
            fallback.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
            fallback.onload = function () {
              setTimeout(function () {
                if (window.XLSX && window.XLSX.read) {
                  _sheetJsLoaded = true;
                  resolve();
                } else {
                  reject(new Error("SheetJS loaded but XLSX.read not available"));
                }
              }, 100);
            };
            fallback.onerror = function () { reject(new Error("Failed to load SheetJS from fallback")); };
            document.head.appendChild(fallback);
          }
        }, 100);
      };
      script.onerror = function () {
        // Try fallback CDN on primary failure
        var fallback = document.createElement("script");
        fallback.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
        fallback.onload = function () {
          setTimeout(function () {
            _sheetJsLoaded = true;
            resolve();
          }, 100);
        };
        fallback.onerror = function () { reject(new Error("Failed to load SheetJS")); };
        document.head.appendChild(fallback);
      };
      document.head.appendChild(script);
    });
  }

  function downloadTemplate() {
    if (!window.XLSX || !window.XLSX.utils) {
      MessageBox.error("SheetJS library not loaded. Please close and reopen the dialog.");
      return;
    }
    var headers = Object.keys(COLUMN_MAP);
    var ws = window.XLSX.utils.aoa_to_sheet([headers]);
    var wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, "CostBookings");
    ws["!cols"] = headers.map(function () { return { wch: 22 }; });
    window.XLSX.writeFile(wb, "CostBooking_Template.xlsx");
    MessageToast.show("Template downloaded!");
  }

  function parseFile(oFile) {
    if (!window.XLSX || !window.XLSX.read) {
      MessageBox.error("SheetJS library not loaded. Please close and reopen the dialog.");
      return;
    }
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var wb = window.XLSX.read(e.target.result, { type: "array", cellDates: true });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var aRows = window.XLSX.utils.sheet_to_json(ws, { defval: "" });

        _parsedRecords = aRows.map(function (row) {
          var mapped = {};
          Object.keys(row).forEach(function (col) {
            var field = COLUMN_MAP[col.trim()];
            if (field) {
              var val = row[col];
              if (val instanceof Date) val = val.toISOString().split("T")[0];
              if (NUMERIC.indexOf(field) > -1) val = val !== "" ? (parseFloat(val) || null) : null;
              if (INTEGERS.indexOf(field) > -1) val = val !== "" ? (parseInt(val) || null) : null;
              mapped[field] = val;
            }
          });
          return mapped;
        });

        _uploadModel.setData({ records: _parsedRecords, count: _parsedRecords.length });
        MessageToast.show(_parsedRecords.length + " records parsed from Excel");
      } catch (err) {
        MessageBox.error("Failed to parse Excel: " + err.message);
      }
    };
    reader.readAsArrayBuffer(oFile);
  }

  function uploadRecords() {
    if (!_parsedRecords.length) {
      MessageBox.warning("No records to upload. Select a file first.");
      return;
    }

    sap.ui.core.BusyIndicator.show(0);

    fetch("/odata/v4/cost-booking/uploadBatch", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ records: _parsedRecords })
    })
    .then(function (r) { return r.json(); })
    .then(function (result) {
      sap.ui.core.BusyIndicator.hide();
      var oResult;
      try { oResult = JSON.parse(result.value || "{}"); } catch(e) { oResult = { success: 0, failed: 0, errors: [] }; }

      var errorMap = {};
      (oResult.errors || []).forEach(function (e) { errorMap[e.row] = e.error; });

      var updated = _parsedRecords.map(function (rec, idx) {
        var copy = Object.assign({}, rec);
        if (errorMap[idx + 1]) {
          copy._status = "❌ Failed"; copy._error = errorMap[idx + 1]; copy._highlight = "Error";
        } else {
          copy._status = "✅ OK"; copy._error = ""; copy._highlight = "Success";
        }
        return copy;
      });
      _uploadModel.setData({ records: updated, count: updated.length });

      if (oResult.failed === 0) {
        MessageToast.show("All " + oResult.success + " records uploaded!");
        setTimeout(function () { if (_dialog) _dialog.close(); }, 1500);
      } else {
        MessageBox.warning(oResult.failed + " of " + oResult.total + " failed. See Error column.");
      }
    })
    .catch(function (err) {
      sap.ui.core.BusyIndicator.hide();
      MessageBox.error("Upload failed: " + err.message);
    });
  }

  function buildDialog() {
    // Build the dialog programmatically to avoid fragment binding issues
    var oFileUploader = new FileUploader({
      fileType: ["xlsx", "xls"],
      placeholder: "Choose .xlsx file",
      style: "Emphasized",
      width: "300px",
      change: function (oEvent) {
        var aFiles = oEvent.getParameter("files");
        if (aFiles && aFiles.length > 0) {
          parseFile(aFiles[0]);
        }
      }
    });

    var oPreviewTable = new Table({
      growing: true, growingThreshold: 20,
      noDataText: "No data — select an Excel file to preview",
      columns: [
        new Column({ width: "80px", header: new Label({ text: "Status" }) }),
        new Column({ header: new Label({ text: "Employee" }) }),
        new Column({ header: new Label({ text: "Department" }) }),
        new Column({ header: new Label({ text: "Chapter Lead" }) }),
        new Column({ header: new Label({ text: "Rate" }) }),
        new Column({ header: new Label({ text: "Vendor" }) }),
        new Column({ header: new Label({ text: "Error" }) })
      ],
      items: {
        path: "uploadModel>/records",
        template: new ColumnListItem({
          highlight: "{uploadModel>_highlight}",
          cells: [
            new Text({ text: "{uploadModel>_status}" }),
            new Text({ text: "{uploadModel>employeeName}" }),
            new Text({ text: "{uploadModel>departmentGroup}" }),
            new Text({ text: "{uploadModel>chapterLead}" }),
            new Text({ text: "{uploadModel>rate}" }),
            new Text({ text: "{uploadModel>vendorName}" }),
            new Text({ text: "{uploadModel>_error}", wrapping: true })
          ]
        })
      }
    });
    oPreviewTable.setModel(_uploadModel, "uploadModel");

    _dialog = new Dialog({
      title: "📤 Upload Cost Bookings",
      contentWidth: "850px",
      contentHeight: "520px",
      resizable: true,
      draggable: true,
      content: [
        new VBox({ class: "sapUiSmallMargin", items: [
          new Title({ text: "Step 1: Download Template", level: "H5" }),
          new HBox({ class: "sapUiTinyMarginTop sapUiSmallMarginBottom", alignItems: "Center", items: [
            new Button({ text: "Download Template", icon: "sap-icon://download", type: "Emphasized", press: downloadTemplate }),
            new Text({ text: "  Fill data, then upload below." }).addStyleClass("sapUiSmallMarginBegin")
          ]}),
          new Title({ text: "Step 2: Select & Upload", level: "H5" }),
          new HBox({ class: "sapUiTinyMarginTop sapUiSmallMarginBottom", alignItems: "Center", items: [
            oFileUploader,
            new Button({ text: "Upload to System", icon: "sap-icon://upload", type: "Accept", press: uploadRecords }).addStyleClass("sapUiSmallMarginBegin")
          ]}),
          new Title({ text: "Preview", level: "H5" }),
          new Text({ text: "{uploadModel>/count} records parsed" }).setModel(_uploadModel, "uploadModel"),
          oPreviewTable
        ]})
      ],
      endButton: new Button({ text: "Close", press: function (oEvent) { oEvent.getSource().getParent().close(); } })
    });

    return _dialog;
  }

  // Public handler called from manifest action
  return {
    onOpenUploadDialog: function () {
      loadSheetJS().then(function () {
        if (!_dialog) {
          buildDialog();
        }
        // Reset state
        _parsedRecords = [];
        _uploadModel.setData({ records: [], count: 0 });
        _dialog.open();
      }).catch(function (err) {
        MessageBox.error("Failed to initialize: " + err.message);
      });
    }
  };
});
