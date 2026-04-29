sap.ui.define(["sap/ui/core/routing/HashChanger"], function (HashChanger) {
  "use strict";
  return {
    onBackToList: function () {
      // Navigate to List Report (root hash)
      HashChanger.getInstance().setHash("");
    }
  };
});
