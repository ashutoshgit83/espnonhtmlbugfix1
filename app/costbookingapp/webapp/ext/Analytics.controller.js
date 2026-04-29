sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/viz/ui5/data/FlattenedDataset",
    "sap/viz/ui5/controls/common/feeds/FeedItem"
], function (Controller, JSONModel, FlattenedDataset, FeedItem) {
    "use strict";

    return Controller.extend("esp.costbooking.costbookingapp.ext.Analytics", {

        onInit: function () {
            this._loadData();
        },

        _loadData: function () {
            var that = this;

            fetch("../odata/v4/cost-booking/CostBookings?$select=departmentGroup,plwCostBookingStatus,srnStatus&$filter=IsActiveEntity eq true", {
                headers: { "Accept": "application/json" }
            })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                var aRecords = data.value || [];
                that._buildBookingChart(aRecords);
                that._buildSrnChart(aRecords);
            })
            .catch(function (err) {
                console.error("[Analytics] Error:", err);
            });
        },

        _buildBookingChart: function (aRecords) {
            var oAgg = {};
            aRecords.forEach(function (r) {
                var dept = r.departmentGroup || "Unknown";
                var status = r.plwCostBookingStatus || "Unknown";
                var key = dept + "|" + status;
                if (!oAgg[key]) oAgg[key] = { Department: dept, Status: status, Count: 0 };
                oAgg[key].Count++;
            });

            var oChart = this.byId("donutChart");
            var oModel = new JSONModel({ data: Object.values(oAgg) });

            var oDataset = new FlattenedDataset({
                dimensions: [
                    { name: "Department", value: "{Department}" },
                    { name: "Booking Status", value: "{Status}" }
                ],
                measures: [
                    { name: "Count", value: "{Count}" }
                ],
                data: { path: "/data" }
            });

            oChart.setDataset(oDataset);
            oChart.setModel(oModel);
            oChart.removeAllFeeds();
            oChart.addFeed(new FeedItem({ uid: "color", type: "Dimension", values: ["Booking Status"] }));
            oChart.addFeed(new FeedItem({ uid: "size", type: "Measure", values: ["Count"] }));
            oChart.setVizProperties({
                plotArea: {
                    dataLabel: { visible: true, type: "value" },
                    colorPalette: ["#2B7D2B", "#BB0000", "#E78C07", "#5899DA", "#945ECF"]
                },
                legend: { visible: true },
                title: { visible: true, text: "PLW Booking Status Distribution" },
                interaction: { selectability: { mode: "EXCLUSIVE" } }
            });
        },

        _buildSrnChart: function (aRecords) {
            var oAgg = {};
            aRecords.forEach(function (r) {
                var dept = r.departmentGroup || "Unknown";
                var status = r.srnStatus || "Unknown";
                var key = dept + "|" + status;
                if (!oAgg[key]) oAgg[key] = { Department: dept, Status: status, Count: 0 };
                oAgg[key].Count++;
            });

            var oChart = this.byId("srnDonutChart");
            var oModel = new JSONModel({ data: Object.values(oAgg) });

            var oDataset = new FlattenedDataset({
                dimensions: [
                    { name: "Department", value: "{Department}" },
                    { name: "SRN Status", value: "{Status}" }
                ],
                measures: [
                    { name: "Count", value: "{Count}" }
                ],
                data: { path: "/data" }
            });

            oChart.setDataset(oDataset);
            oChart.setModel(oModel);
            oChart.removeAllFeeds();
            oChart.addFeed(new FeedItem({ uid: "color", type: "Dimension", values: ["SRN Status"] }));
            oChart.addFeed(new FeedItem({ uid: "size", type: "Measure", values: ["Count"] }));
            oChart.setVizProperties({
                plotArea: {
                    dataLabel: { visible: true, type: "value" },
                    colorPalette: ["#5899DA", "#E78C07", "#BB0000", "#2B7D2B", "#945ECF"]
                },
                legend: { visible: true },
                title: { visible: true, text: "SRN Status Distribution" },
                interaction: { selectability: { mode: "EXCLUSIVE" } }
            });
        },

        onNavBack: function () {
            window.history.back();
        }
    });
});
