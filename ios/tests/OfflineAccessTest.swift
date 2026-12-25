import Foundation

@main
struct OfflineAccessTest {
    static func main() throws {
        let now = Date().timeIntervalSince1970*1000
        var record:[String:Any] = ["owner":"school/teacher"]
        precondition(OfflineAccess.remaining(record)==0)
        try OfflineAccess.issue(&record,["offlineAccessDays":1,"verifiedAtMs":now])
        let data = try JSONSerialization.data(withJSONObject:record)
        record = try JSONSerialization.jsonObject(with:data) as! [String:Any]
        let elapsed = record["elapsed"] as! Double
        precondition(OfflineAccess.remaining(record)>0)
        precondition(OfflineAccess.remaining(record,now:now+86400000)==0)
        precondition(OfflineAccess.remaining(record,now:now,uptime:elapsed+86400000)==0)
        precondition(OfflineAccess.remaining(record,now:now-120001)==0)
        record["owner"]="other"
        precondition(OfflineAccess.remaining(record)==0)
        precondition((try? OfflineAccess.issue(&record,["offlineAccessDays":8,"verifiedAtMs":now])) == nil)
    }
}
