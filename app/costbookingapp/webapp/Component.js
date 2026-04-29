sap.ui.define(
    ["sap/fe/core/AppComponent", "esp/costbooking/costbookingapp/ext/ChatWidget"],
    function (Component, ChatWidget) {
        "use strict";

        return Component.extend("esp.costbooking.costbookingapp.Component", {
            metadata: {
                manifest: "json"
            },
            init: function () {
                Component.prototype.init.apply(this, arguments);
                // Initialize floating AI chatbot
                ChatWidget.init();
            }
        });
    }
);
