"""Linux only. Deny network sockets before importing the inference runtime."""
import ctypes as c, errno, socket, sys
def restrict(onnx=True):
    lib=c.CDLL("libseccomp.so.2")
    lib.seccomp_init.argtypes=[c.c_uint32]; lib.seccomp_init.restype=c.c_void_p
    lib.seccomp_rule_add.argtypes=[c.c_void_p,c.c_uint32,c.c_int,c.c_uint]
    lib.seccomp_load.argtypes=[c.c_void_p]; lib.seccomp_release.argtypes=[c.c_void_p]
    ctx=lib.seccomp_init(0x7fff0000)
    if not ctx:raise RuntimeError("Cannot initialize network filter")
    for call in (b"socket",b"connect",b"sendto",b"sendmsg",b"sendmmsg"):
        nr=lib.seccomp_syscall_resolve_name(call)
        if nr<0 or lib.seccomp_rule_add(ctx,0x50000|errno.EPERM,nr,0)!=0: raise RuntimeError("Cannot deny sockets")
    if lib.seccomp_load(ctx)!=0:raise RuntimeError("Cannot apply network filter")
    lib.seccomp_release(ctx)
    try: socket.socket()
    except PermissionError: pass
    else: raise RuntimeError("Socket test failed")
    if not onnx: return
    import onnxruntime as ort
    ort.disable_telemetry_events()
if __name__=="__main__":
    restrict()
    print("Network sockets denied. ONNX telemetry disabled.")
