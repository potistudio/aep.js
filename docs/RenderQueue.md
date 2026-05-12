# Render Queue

## LRdr

### Rout

| Offset | Size   | Type     | Description          |
| ------ | ------ | -------- | -------------------- |
| 0      | 4      | FourCC   | "Rout"               |
| 4      | 4      | u32      | Chunk Size           |
| 12     | 20 × N | Struct[] | Array of Queue Items |

Queue Item

```hex
{$1} 00 00 11 80 00 00 11 A0 00 00 7B 80 00 00 11 A0 00 00 88
```

`$1` becomes `0x40` when it is the last item.  
other status or marked as rendered, it becomes `0x00`.

### ldat

| Offset | Size | Type   | Description     |
| ------ | ---- | ------ | --------------- |
| 0      | 4    | FourCC | "ldat"          |
| 4      | 4    | u32    | Chunk Size      |
| 64     | 2    | u16    | `Quality`       |
| 66     | 2    | u16    | `Resolution`(x) |
| 68     | 2    | u16    | `Resolution`(y) |

#### Note

- `Quality`
  - `0x00`: Wireframe
  - `0x01`: Draft
  - `0x02`: Best
  - `0x03`: Current Settings

- `Resolution`
  - (`0x01`, `0x01`): Full
  - (`0x02`, `0x02`): Half
  - (`0x03`, `0x03`): Third
  - (`0x04`, `0x04`): Quater
  - others: Custom

## Litm

| Offset | Size | Type   | Description               |
| ------ | ---- | ------ | ------------------------- |
| 0      | 4    | FourCC | "Litm"                    |
| 4      | 4    | FourCC | Second FourCC "LIST"      |
| 8      | 4    | u32    | Chunk Size                |
| 12     | 4    | u32    | Third FourCC "list"       |
| 16     | 60?  | <lhd3> | "lhd3" Structure          |
| ?      | ?    | <ldat> | ["ldat" Structure](#ldat) |

### ldat

| Offset | Size | Type    | Description                                           |
| ------ | ---- | ------- | ----------------------------------------------------- |
| 0      | 4    | FourCC  | "ldat"                                                |
| 4      | 4    | u32     | Chunk Size                                            |
| ?      | ?    | ?       | ?                                                     |
| 12     | 4    | u32     | Whether `Use Region of Interest` in `Crop` is Enabled |
| 23     | 1    | boolean | Whether `Video Output` is Enabled                     |
| 35     | 1    | boolean | Whether `Resize` is Enabled                           |
| 39     | 1    | boolean | Whether `Crop` is Enabled                             |
| 40     | 2    | u16     | Crop Top                                              |
| 42     | 2    | u16     | Crop Left                                             |
| 44     | 2    | u16     | Crop Bottom                                           |
| 46     | 2    | u16     | Crop Right                                            |
| 49     | 1    | boolean | `Audio Output On` / `Audio Output Off`                |
| 50     | 1    | boolean | Whether `Audio Output Auto`                           |
| ?      | ?    | ?       | <Unknown>                                             |

#### Note

- `Use Region of Interest` -> `0x38` is enabled, `0x28` is disabled.
- When `Audio Output On` and audio data is disabled(Sample Rate, Bit Depth, Channel), Ae automatically set them to maximum value.
- When `Video Output` is enabled and video config is not set, Ae notifies "Settings mismatch..." and automatically set them to default value.

#### Notes

## Audio

| Offset | Size | Type   | Description |
| ------ | ---- | ------ | ----------- |
| 0      | 4    | FourCC | "Roou"      |
| 4      | 4    | u32    | Chunk size  |
| ?      | ?    | ?      | ?           |
| 44     | 2    | u16    | Width       |
| 48     | 2    | u16    | Height      |
| ?      | ?    | ?      | ?           |
| 108    | 8    | f64    | Sample Rate |
| 118    | 2    | u16    | Bit Depth   |
| 120    | 2    | u16    | Channel     |

### Channel

Chunk: `RIFX > LRdr > LItm > Lom  > ROOU > FIEL` +31

- `0x02`: Stereo
- `0x01`: Mono
- `0x00`: If `Audio Output Off`
