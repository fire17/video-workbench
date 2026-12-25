"""The same downsampler is used for live mic input and the integration benchmark."""
import numpy as np
WINDOW=np.hamming(37)
T=np.arange(-18,19)
FIR=.611*np.sinc(T*.611)*WINDOW
FIR/=FIR.sum()
class Resample:
    """24 kHz PCM to 16 kHz, 20 ms at a time, 18 sample delay plus interpolation."""
    def __init__(self):
        self.past=np.zeros(36)
    def next(self,x):
        both=np.concatenate((self.past,x))
        self.past=both[-36:].copy()
        filtered=np.convolve(both,FIR,mode='valid')
        out=np.empty(320)
        out[::2]=filtered[::3];out[1::2]=.5*(filtered[1::3]+filtered[2::3])
        return out
