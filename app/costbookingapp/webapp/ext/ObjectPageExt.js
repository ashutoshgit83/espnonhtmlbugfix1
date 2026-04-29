sap.ui.define([
    "sap/ui/core/mvc/ControllerExtension"
], function (ControllerExtension) {
    "use strict";
    return ControllerExtension.extend("esp.costbooking.costbookingapp.ext.ObjectPageExt", {
        onBackToList: function () {
            window.history.go(-1);
        }
    });
});
