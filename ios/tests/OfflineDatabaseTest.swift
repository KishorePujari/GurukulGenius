import Foundation

@main
struct RecordTest {
    static func main() throws {
        let db=OfflineDatabase()
        defer {try? db.erase()}
        let scope=["https://school.example","school","teacher","campus","TEACHER"]
        func session(_ scope:[String])->[String:Any] {
            ["persist":true,"session":"one","draftSession":"first",
             "owner":String(decoding:try! JSONSerialization.data(withJSONObject:scope),as:UTF8.self)]
        }
        var input:[String:Any]=["op":"put","resource":"feed:work:timetable","scope":scope,"session":"one",
            "ward":"","epoch":"epoch","expires":Int64(Date().timeIntervalSince1970*1000)+60000,"payload":"private-test-marker"]
        let saved=session(scope)
        _=try db.run(input,saved:saved)
        db.close()
        let file=try FileManager.default.contentsOfDirectory(at:db.scratch,includingPropertiesForKeys:nil).first!
        let bytes=try Data(contentsOf:file)
        precondition(!bytes.starts(with:"SQLite format".utf8) && bytes.range(of:Data("private-test-marker".utf8))==nil)
        input["op"]="get"
        let original=try db.run(input,saved:saved)
        precondition(original["payload"] as? String=="private-test-marker")
        for index in scope.indices {
            var other=scope
            other[index]="other"
            input["scope"]=other
            precondition((try? db.run(input,saved:saved))==nil)
            let isolated=try db.run(input,saved:session(other))
            precondition(isolated.isEmpty)
        }
        input["scope"]=scope
        input["op"]="put"
        input["revision"]="stale"
        precondition((try? db.run(input,saved:saved))==nil)
        input["revision"]=original["revision"]
        input["expires"]=Int64(1)
        precondition((try? db.run(input,saved:saved))==nil)
        for resource in ["attendance-pending","workflow-pending","draft:homework","draft:message"] {
            var pending=input
            pending["resource"]=resource
            pending["revision"]=nil
            pending["expires"]=Int64(Date().timeIntervalSince1970*1000)+60000
            _=try db.run(pending,saved:saved)
            db.close()
            var renewed=saved
            renewed["session"]="two"
            pending["session"]="two"
            pending["op"]="get"
            let recovered=try db.run(pending,saved:renewed)
            precondition(recovered["payload"] as? String=="private-test-marker")
            renewed["draftSession"]="different"
            let isolated=try db.run(pending,saved:renewed)
            precondition(isolated.isEmpty)
        }
        print("Encrypted reopen, recovery, scope isolation, stale write and expiry checks passed")
    }
}
