function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("Quiz_Results");
    if (!sheet) {
      sheet = ss.insertSheet("Quiz_Results");
      sheet.appendRow([
        "Attempt ID", "अंतिम समय", "स्थिति", "HLB / सर्कल",
        "कार्मिक का नाम", "मोबाइल नं.", "हल किए प्रश्न",
        "कुल प्रश्न", "स्कोर (सही)", "प्रतिशत (%)", "समय (सेकंड)"
      ]);
      sheet.getRange(1, 1, 1, 11).setFontWeight("bold");
    }

    var rowValues = [
      data.attemptId || "",
      data.timestamp || new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
      data.status || "अधूरा",
      data.hlb || "",
      data.name || "",
      data.mobile || "",
      data.answered || 0,
      data.total || 20,
      data.score || 0,
      data.percent || 0,
      data.durationSec || 0
    ];

    // Upsert by Attempt ID so partial updates overwrite the same attempt row cleanly
    var lastRow = sheet.getLastRow();
    var foundRow = -1;
    if (lastRow >= 2 && data.attemptId) {
      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (ids[i][0] === data.attemptId) {
          foundRow = i + 2;
          break;
        }
      }
    }

    if (foundRow > 0) {
      sheet.getRange(foundRow, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
