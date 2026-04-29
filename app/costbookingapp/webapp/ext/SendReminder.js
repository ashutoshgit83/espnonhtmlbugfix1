sap.ui.define([], function () {
    "use strict";
    return {
        onSendReminder: function () {
            // Fetch chapter leads with emails
            fetch("/odata/v4/cost-booking/ChapterLeads?$select=code,name,email", {
                headers: { "Accept": "application/json" }
            })
            .then(function (r) { return r.json(); })
            .then(function (leadData) {
                var aLeads = leadData.value || [];
                var oLeadEmailMap = {};
                aLeads.forEach(function (l) {
                    oLeadEmailMap[l.code] = { name: l.name, email: l.email };
                });

                // Fetch bookings where SRN status is NOT Booked
                return fetch("/odata/v4/cost-booking/CostBookings?$select=employeeName,chapterLead,departmentGroup,srnId,srnStatus,plwCostBookingStatus&$filter=IsActiveEntity eq true", {
                    headers: { "Accept": "application/json" }
                })
                .then(function (r) { return r.json(); })
                .then(function (bookingData) {
                    var aBookings = bookingData.value || [];

                    // Filter: SRN status NOT "Booked"
                    var aNotBooked = aBookings.filter(function (b) {
                        return b.plwCostBookingStatus !== "Booked";
                    });

                    if (!aNotBooked.length) {
                        sap.m.MessageToast.show("All records are already Booked. No reminders needed.");
                        return;
                    }

                    // Group by chapter lead
                    var oGrouped = {};
                    aNotBooked.forEach(function (b) {
                        var lead = b.chapterLead || "Unknown";
                        if (!oGrouped[lead]) oGrouped[lead] = [];
                        oGrouped[lead].push(b);
                    });

                    // Build mailto for each chapter lead
                    var aMailLinks = [];
                    Object.keys(oGrouped).forEach(function (leadName) {
                        var leadInfo = oLeadEmailMap[leadName];
                        if (!leadInfo || !leadInfo.email) return;

                        var aRecs = oGrouped[leadName];
                        var sSubject = "Reminder: " + aRecs.length + " Cost Booking(s) Not Yet Booked - Action Required";

                        var sBody = "Dear " + leadInfo.name + ",\n\n";
                        sBody += "This is a reminder that the following " + aRecs.length + " cost booking(s) under your chapter are not yet in 'Booked' status:\n\n";
                        sBody += "─────────────────────────────────────\n";
                        aRecs.forEach(function (r, i) {
                            sBody += (i + 1) + ". Employee: " + (r.employeeName || "N/A") + "\n";
                            sBody += "   Department: " + (r.departmentGroup || "N/A") + "\n";
                            sBody += "   SRN ID: " + (r.srnId || "N/A") + "\n";
                            sBody += "   SRN Status: " + (r.srnStatus || "N/A") + "\n";
                            sBody += "   Booking Status: " + (r.plwCostBookingStatus || "N/A") + "\n";
                            sBody += "─────────────────────────────────────\n";
                        });
                        sBody += "\nPlease take the necessary action to complete the booking process.\n\n";
                        sBody += "Regards,\nESP Cost Booking System";

                        var sMailto = "mailto:" + encodeURIComponent(leadInfo.email)
                            + "?subject=" + encodeURIComponent(sSubject)
                            + "&body=" + encodeURIComponent(sBody);

                        aMailLinks.push({ name: leadInfo.name, email: leadInfo.email, count: aRecs.length, mailto: sMailto });
                    });

                    if (!aMailLinks.length) {
                        sap.m.MessageToast.show("No chapter lead emails configured.");
                        return;
                    }

                    // Show confirmation dialog with list of emails to send
                    var sDialogContent = aMailLinks.length + " chapter lead(s) have unboooked records:\n\n";
                    aMailLinks.forEach(function (m) {
                        sDialogContent += "• " + m.name + " (" + m.count + " records) → " + m.email + "\n";
                    });

                    sap.m.MessageBox.confirm(sDialogContent + "\nOpen Outlook to send reminder emails?", {
                        title: "Send Booking Reminders",
                        onClose: function (action) {
                            if (action === "OK") {
                                aMailLinks.forEach(function (m, idx) {
                                    setTimeout(function () {
                                        window.open(m.mailto, "_blank");
                                    }, idx * 500);
                                });
                                sap.m.MessageToast.show("Opening Outlook for " + aMailLinks.length + " email(s)...");
                            }
                        }
                    });
                });
            })
            .catch(function (err) {
                sap.m.MessageBox.error("Failed to fetch data: " + err.message);
            });
        }
    };
});
