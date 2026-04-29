sap.ui.define(["sap/ui/core/routing/HashChanger"], function (HashChanger) {
  "use strict";
  return {
    onNavigateToAnalytics: function () {
      // Use hash-based navigation to stay within the app
      HashChanger.getInstance().setHash("analytics");
    }
  };
});
