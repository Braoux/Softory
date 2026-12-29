"""Offline unit tests: no sudo, OCI, network, VM gate or guest invocation."""
import importlib.util
import json
import sys
import tempfile
import time
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("qualify", Path(__file__).with_name("qualify.py"))
q = importlib.util.module_from_spec(spec)
spec.loader.exec_module(q)

class QualificationContract(unittest.TestCase):
    def test_virtualization_refusals(self):
        for kind in ("microsoft", "qemu", "kvm"):
            self.assertTrue(q.vm_eligible(kind, 1, "6.8.0-generic", "x86_64", 1000, ("ubuntu","24.04")))
        for kind, container, kernel, machine, uid, distro in [
            ("none",1,"6.8","x86_64",1000,("ubuntu","24.04")),
            ("wsl",1,"6.8","x86_64",1000,("ubuntu","24.04")),
            ("kvm",0,"6.8","x86_64",1000,("ubuntu","24.04")),
            ("microsoft",1,"microsoft-standard-WSL2","x86_64",1000,("ubuntu","24.04")),
            ("qemu",1,"6.8","aarch64",1000,("ubuntu","24.04")),
            ("kvm",1,"6.8","x86_64",0,("ubuntu","24.04")),
            ("kvm",1,"6.8","x86_64",1000,("ubuntu","22.04")),
        ]:
            self.assertFalse(q.vm_eligible(kind,container,kernel,machine,uid,distro))

    def test_exact_profiles(self):
        for a,b in (("a","b"),("b","a")):
            s=q.specification(a,"/tmp/fixture/host-canary",1234,100,200)
            self.assertEqual(s["root"],{"path":"rootfs","readonly":True})
            self.assertEqual(s["process"]["user"],{"uid":65534,"gid":65534,"additionalGids":[]})
            self.assertTrue(s["process"]["noNewPrivileges"])
            self.assertEqual(set(s["process"]["capabilities"]),{"bounding","effective","inheritable","permitted","ambient"})
            self.assertTrue(all(v==[] for v in s["process"]["capabilities"].values()))
            self.assertEqual(s["process"]["args"],["/probe",a,"/tmp/fixture/host-canary","1234","100","200"])
            self.assertEqual(s["process"]["env"],["PATH=/"])
            self.assertEqual(s["mounts"],[{"destination":"/proc","type":"proc","source":"proc","options":["nosuid","noexec","nodev","ro"]}])
            self.assertEqual(s["linux"]["namespaces"],[{"type":t} for t in ("pid","ipc","uts","mount","network")])
            self.assertEqual(s["linux"]["resources"],{"memory":{"limit":268435456},"cpu":{"quota":50000,"period":100000},"pids":{"limit":32}})
            self.assertNotEqual(q.marker(a),q.marker(b))
        with self.assertRaises(q.Refused):
            q.specification("x","/tmp/fixture",1,100,0)
        self.assertEqual(q.FLAGS,("--platform=systrap","--network=none","--directfs=false"))

    def test_state_requires_identity(self):
        good={"id":"softory-vm-a","bundle":"/tmp/scope-a","status":"running","pid":123}
        self.assertEqual(q.validate_state(json.dumps(good),"softory-vm-a",Path("/tmp/scope-a")),123)
        for key,value in (("id","softory-vm-b"),("bundle","/tmp/other"),("status","stopped"),("pid",True),("pid",0)):
            with self.assertRaises(q.Refused):
                q.validate_state(json.dumps(dict(good,**{key:value})),"softory-vm-a",Path("/tmp/scope-a"))

    def test_pipe_live_marker_and_bounded_output(self):
        child=q.spawn([sys.executable,"-I","-c","import time;print('known-marker',flush=True);time.sleep(0.3)"])
        try:
            until=time.monotonic()+2
            while b"known-marker" not in child.snapshot().splitlines() and time.monotonic()<until:
                time.sleep(0.01)
            self.assertIn(b"known-marker",child.snapshot().splitlines())
            self.assertEqual(child.process.wait(timeout=2),0)
            self.assertEqual(child.done(2),b"known-marker\n")
        finally:
            if child.process.poll() is None:
                child.process.kill();child.process.wait()
            child.process.stdout.close()
        with self.assertRaises(q.Refused):
            q.run([sys.executable,"-I","-c","print('x'*70000)"],seconds=3)

    def test_config_immediate_reread(self):
        with tempfile.TemporaryDirectory() as tmp:
            bundle=Path(tmp); config=bundle/"config.json"
            expected=q.specification("a","/tmp/fixture/host-canary",1234,100,0)
            config.write_text(json.dumps(expected,sort_keys=True));config.chmod(0o600)
            q.verify_bundle_config(bundle,expected)
            config.write_text(json.dumps(dict(expected,root={"path":"rootfs","readonly":False}),sort_keys=True))
            with self.assertRaises(q.Refused):
                q.verify_bundle_config(bundle,expected)
            config.unlink()
            target=bundle/"other";target.write_text(json.dumps(expected,sort_keys=True));target.chmod(0o600)
            config.symlink_to(target)
            with self.assertRaises(q.Refused):
                q.verify_bundle_config(bundle,expected)

    def test_pin(self):
        self.assertEqual(q.ARCHIVE_SIZE,65941532)
        self.assertEqual(q.ARCHIVE_SHA,"f743ce42a8bc2f7de860969e67577c22bf21dcc0d1235cc5fbbbde683971323a")
        self.assertEqual(q.MARKER_BYTES,b"SOFTORY_DEDICATED_DISPOSABLE_VM_V1\n")

if __name__=="__main__":
    unittest.main()
