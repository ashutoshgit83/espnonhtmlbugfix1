sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/viz/ui5/data/FlattenedDataset",
  "sap/viz/ui5/controls/common/feeds/FeedItem",
  "sap/m/Dialog",
  "sap/m/Table",
  "sap/m/Column",
  "sap/m/ColumnListItem",
  "sap/m/Label",
  "sap/m/Text",
  "sap/m/Button"
], function (Controller, JSONModel, FlattenedDataset, FeedItem,
             Dialog, Table, Column, ColumnListItem, Label, Text, Button) {
  "use strict";

  return Controller.extend("esp.costbooking.costbookingapp.ext.AnalyticsPage", {

    _allRecords: [],

    onInit: function () {
      this.getView().setModel(new JSONModel({ totalRecords: 0 }), "analyticsModel");
      this._loadData();
    },

    onNavBack: function () {
      // Navigate back to List Report (root hash)
      sap.ui.require(["sap/ui/core/routing/HashChanger"], function (HashChanger) {
        HashChanger.getInstance().setHash("");
      });
    },

    onRefreshData: function () {
      this._loadData();
    },

    _loadData: function () {
      var that = this;
      var sUrl = "/odata/v4/cost-booking/CostBookings?$select=employeeName,departmentGroup,chapterLead,plwCostBookingStatus,srnStatus,srnId,annualRate,annualRateEuro,vendorName,skill,capacityUtilized&$filter=IsActiveEntity eq true";

      fetch(sUrl, { headers: { "Accept": "application/json" } })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          that._allRecords = data.value || [];
          that.getView().getModel("analyticsModel").setProperty("/totalRecords", that._allRecords.length);
          that._renderCharts();
        });
    },

    _renderCharts: function () {
      this._buildDonut("bookingChart", "Dept - Status", this._aggregate("plwCostBookingStatus"),
        ["#2B7D2B","#BB0000","#E78C07","#5899DA","#945ECF","#13A4B4"]);
      this._buildDonut("srnChart", "Dept - SRN Status", this._aggregate("srnStatus"),
        ["#5899DA","#E78C07","#BB0000","#2B7D2B","#945ECF","#13A4B4"]);
      this._buildDonut("utilChart", "Utilization Band", this._aggregateUtilization(),
        ["#BB0000","#E78C07","#F2D249","#5899DA","#2B7D2B"]);
    },

    _aggregate: function (sField) {
      var map = {};
      this._allRecords.forEach(function (r) {
        var key = (r.departmentGroup || "N/A") + " - " + (r[sField] || "N/A");
        if (!map[key]) map[key] = { label: key, count: 0 };
        map[key].count++;
      });
      return Object.values(map);
    },

    _aggregateUtilization: function () {
      var map = {};
      this._allRecords.forEach(function (r) {
        var cap = parseFloat(r.capacityUtilized) || 0;
        if (cap >= 100) return;
        var band;
        if (cap === 0) band = "0% (Not Assigned)";
        else if (cap <= 25) band = "1-25%";
        else if (cap <= 50) band = "26-50%";
        else if (cap <= 75) band = "51-75%";
        else band = "76-99%";
        if (!map[band]) map[band] = { label: band, count: 0 };
        map[band].count++;
      });
      return Object.values(map);
    },

    _buildDonut: function (sChartId, sDimLabel, aData, aColors) {
      var oChart = this.byId(sChartId);
      if (!oChart) return;

      oChart.destroyDataset();
      oChart.destroyFeeds();

      var oModel = new JSONModel({ results: aData });
      var oDataset = new FlattenedDataset({
        dimensions: [{ name: sDimLabel, value: "{label}" }],
        measures: [{ name: "Count", value: "{count}" }],
        data: { path: "/results" }
      });

      oChart.setDataset(oDataset);
      oChart.setModel(oModel);
      oChart.addFeed(new FeedItem({ uid: "color", type: "Dimension", values: [sDimLabel] }));
      oChart.addFeed(new FeedItem({ uid: "size", type: "Measure", values: ["Count"] }));
      oChart.setVizProperties({
        plotArea: { dataLabel: { visible: true }, colorPalette: aColors },
        legend: { visible: true },
        title: { visible: false },
        interaction: { selectability: { mode: "EXCLUSIVE" } }
      });
    },

    onChartSelect: function (oEvent) {
      var aData = oEvent.getParameter("data");
      if (!aData || !aData.length) return;

      var oPoint = aData[0];
      var sLabel = "";
      for (var key in oPoint.data) {
        if (key !== "Count" && key !== "measureNames") {
          sLabel = oPoint.data[key];
          break;
        }
      }
      if (!sLabel) return;

      // Filter matching records for drill-down
      var aFiltered = this._allRecords.filter(function (r) {
        var dept = r.departmentGroup || "N/A";
        var booking = dept + " - " + (r.plwCostBookingStatus || "N/A");
        var srn = dept + " - " + (r.srnStatus || "N/A");
        // Check utilization bands
        var cap = parseFloat(r.capacityUtilized) || 0;
        var band = "";
        if (cap === 0) band = "0% (Not Assigned)";
        else if (cap <= 25) band = "1-25%";
        else if (cap <= 50) band = "26-50%";
        else if (cap <= 75) band = "51-75%";
        else if (cap < 100) band = "76-99%";

        return booking === sLabel || srn === sLabel || band === sLabel;
      });

      this._showDrillDown(sLabel, aFiltered);
    },

    _showDrillDown: function (sTitle, aRecords) {
      var oModel = new JSONModel({ rows: aRecords });
      var oTable = new Table({
        growing: true, growingThreshold: 20,
        columns: [
          new Column({ header: new Label({ text: "Employee" }) }),
          new Column({ header: new Label({ text: "Department" }) }),
          new Column({ header: new Label({ text: "Chapter Lead" }) }),
          new Column({ header: new Label({ text: "Skill" }) }),
          new Column({ header: new Label({ text: "Vendor" }) }),
          new Column({ header: new Label({ text: "Annual Rate (EUR)" }) })
        ],
        items: {
          path: "/rows",
          template: new ColumnListItem({
            cells: [
              new Text({ text: "{employeeName}" }),
              new Text({ text: "{departmentGroup}" }),
              new Text({ text: "{chapterLead}" }),
              new Text({ text: "{skill}" }),
              new Text({ text: "{vendorName}" }),
              new Text({ text: "{annualRateEuro}" })
            ]
          })
        }
      });
      oTable.setModel(oModel);

      var oDialog = new Dialog({
        title: sTitle + " (" + aRecords.length + " records)",
        contentWidth: "700px", contentHeight: "350px",
        resizable: true, draggable: true,
        content: [oTable],
        endButton: new Button({ text: "Close", press: function () { oDialog.close(); oDialog.destroy(); } })
      });
      oDialog.open();
    }
  });
});
