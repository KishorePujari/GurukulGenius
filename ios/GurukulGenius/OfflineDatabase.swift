import Foundation
import CryptoKit
import Security
import SQLCipher

// Accessed exclusively on the shell's serial storage queue.
final class OfflineDatabase {
    enum Failure: Error { case unavailable }
    private var db: OpaquePointer?
    private var current = ""
    #if os(macOS) && DATABASE_TEST
    let scratch=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    private let testKey=SymmetricKey(size:.bits256)
    #endif
    private let service = (Bundle.main.bundleIdentifier ?? "com.evervictus.gurukulgenius") + ".records.v1"
    private var directory: URL {
        #if os(macOS) && DATABASE_TEST
        scratch
        #else
        FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0]
            .appendingPathComponent("OfflineRecords",isDirectory:true)
        #endif
    }
    private func hash(_ value:String) -> String {
        SHA256.hash(data:Data(value.utf8)).map{String(format:"%02x",$0)}.joined()
    }
    private var keyQuery:[String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:service]
    }
    func close(){
        if let db { sqlite3_close_v2(db) }
        db=nil
        current=""
    }
    deinit { close() }
    func erase() throws {
        close()
        #if !os(macOS) || !DATABASE_TEST
        let status=SecItemDelete(keyQuery as CFDictionary)
        guard status==errSecSuccess || status==errSecItemNotFound else {throw Failure.unavailable}
        #endif
        if FileManager.default.fileExists(atPath:directory.path) { try FileManager.default.removeItem(at:directory) }
    }
    private func secret(_ name:String,existing:Bool) throws -> Data {
        #if os(macOS) && DATABASE_TEST
        return testKey.withUnsafeBytes { Data($0) }
        #else
        var q=keyQuery
        q[kSecAttrAccount as String]=name
        q[kSecReturnData as String]=true
        var result:CFTypeRef?
        let status=SecItemCopyMatching(q as CFDictionary,&result)
        if status==errSecSuccess, let key=result as? Data, key.count==32 {return key}
        guard status==errSecItemNotFound,!existing else {throw Failure.unavailable}
        var bytes=[UInt8](repeating:0,count:32)
        guard SecRandomCopyBytes(kSecRandomDefault,32,&bytes)==errSecSuccess else {throw Failure.unavailable}
        let key=Data(bytes)
        q.removeValue(forKey:kSecReturnData as String)
        q[kSecValueData as String]=key
        q[kSecAttrAccessible as String]=kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly
        guard SecItemAdd(q as CFDictionary,nil)==errSecSuccess else {throw Failure.unavailable}
        return key
        #endif
    }
    private func sql(_ text:String,_ args:[String]=[]) throws -> [[String]] {
        var stmt:OpaquePointer?
        guard sqlite3_prepare_v2(db,text,-1,&stmt,nil)==SQLITE_OK else {throw Failure.unavailable}
        defer {sqlite3_finalize(stmt)}
        for (index,value) in args.enumerated() {
            guard sqlite3_bind_text(stmt,Int32(index+1),value,-1,unsafeBitCast(-1,to:sqlite3_destructor_type.self))==SQLITE_OK
                else {throw Failure.unavailable}
        }
        var rows=[[String]]()
        while true {
            let step=sqlite3_step(stmt)
            if step==SQLITE_DONE {return rows}
            guard step==SQLITE_ROW else {throw Failure.unavailable}
            rows.append((0..<sqlite3_column_count(stmt)).map{String(cString:sqlite3_column_text(stmt,$0))})
        }
    }
    private func open(_ name:String) throws {
        if current==name {return}
        close()
        var folder=directory
        try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true,
            attributes:[.protectionKey:FileProtectionType.complete])
        var flags=URLResourceValues()
        flags.isExcludedFromBackup=true
        try folder.setResourceValues(flags)
        let path=folder.appendingPathComponent(name).path
        var key=try secret(name,existing:FileManager.default.fileExists(atPath:path))
        defer { key.resetBytes(in:0..<key.count) }
        do {
            guard sqlite3_open_v2(path,&db,SQLITE_OPEN_READWRITE|SQLITE_OPEN_CREATE,nil)==SQLITE_OK,
                  key.withUnsafeBytes({sqlite3_key(db,$0.baseAddress,32)})==SQLITE_OK,
                  try !sql("PRAGMA cipher_version").isEmpty else {throw Failure.unavailable}
            let version=try sql("PRAGMA user_version").first?.first
            guard version=="0" || version=="1" else {throw Failure.unavailable}
            _=try sql("PRAGMA temp_store=MEMORY")
            _=try sql("CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, revision TEXT NOT NULL, expires INTEGER NOT NULL, feed INTEGER NOT NULL, payload TEXT NOT NULL)")
            if version=="0" { _=try sql("PRAGMA user_version=1") }
            current=name
        } catch {close();throw error}
    }
    func run(_ input:[String:Any],saved:[String:Any]) throws -> [String:Any] {
        guard saved["persist"] as? Bool==true,let session=saved["session"] as? String,
              session==input["session"] as? String,let draftSession=saved["draftSession"] as? String,
              let owner=saved["owner"] as? String,
              let scope=try JSONSerialization.jsonObject(with:Data(owner.utf8)) as? NSArray,
              scope.count==5,scope[1] is String,scope[2] is String,
              let requested=input["scope"] as? NSArray,scope.isEqual(requested),
              let resource=input["resource"] as? String,resource.utf8.count<=1024,
              let epoch=input["epoch"] as? String,let ward=input["ward"] as? String else {throw Failure.unavailable}
        let draft=resource.hasPrefix("draft:"), feed=resource.hasPrefix("feed:")
        guard draft || feed || resource.hasPrefix("[\"calendar\",") ||
            resource.hasPrefix("family:") || ["recent-students","attendance-pending","workflow-pending","teacher-roster","teacher-directory","last-calendar"].contains(resource) else {throw Failure.unavailable}
        try open(hash(owner+"|"+draftSession))
        let fields=[draft || resource=="workflow-pending" || resource=="attendance-pending" ? draftSession : session,ward,epoch,resource]
        let id=hash(String(decoding:try JSONSerialization.data(withJSONObject:fields),as:UTF8.self))
        let now=Int64(Date().timeIntervalSince1970*1000)
        _=try sql("BEGIN IMMEDIATE")
        var result=[String:Any]()
        do {
            _=try sql("DELETE FROM records WHERE expires<=?",[String(now)])
            let old=try sql("SELECT revision,expires,payload FROM records WHERE id=?",[id]).first
            switch input["op"] as? String {
            case "get":
                if let old {result=["revision":old[0],"expires":Int64(old[1]) ?? 0,"payload":old[2]]}
            case "remove": _=try sql("DELETE FROM records WHERE id=?",[id])
            case "put":
                if input["missing"] as? Bool==true && old != nil {break}
                let academic = resource.hasPrefix("feed:dashboard:v1:") || resource.hasPrefix("feed:part:") || resource.hasPrefix("feed:photo:") ||
                    ["teacher-directory","feed:homework","feed:homework-editor","feed:attendance","feed:leaves",
                     "feed:timetable","feed:notices","feed:circulars","feed:calendar"].contains(resource)
                let limit:Int64 = academic ? 366*86400000 :
                    ((draft || resource=="feed:navigation-v1" || resource.hasPrefix("feed:school:v1:")) ? 604800000 : 28800000)
                guard let payload=input["payload"] as? String,payload.utf8.count<=1800000,
                      let expiry=input["expires"] as? Int64,expiry>now,expiry<=now+limit,
                      input["revision"]==nil || input["revision"] as? String==old?.first else {throw Failure.unavailable}
                _=try sql("INSERT OR REPLACE INTO records VALUES(?,?,?,?,?)",[id,UUID().uuidString,String(expiry),feed ? "1":"0",payload])
                if feed {
                    var left=24*1024*1024
                    for row in try sql("SELECT id,length(CAST(payload AS BLOB)) FROM records WHERE feed=1 ORDER BY expires DESC,id") {
                        let bytes=Int(row[1]) ?? 0
                        if bytes<=left {left-=bytes;continue}
                        guard row[0] != id else {throw Failure.unavailable}
                        _=try sql("DELETE FROM records WHERE id=?",[row[0]])
                    }
                }
            default:throw Failure.unavailable
            }
            _=try sql("COMMIT")
            return result
        }catch{_=try? sql("ROLLBACK");throw error}
    }
}
