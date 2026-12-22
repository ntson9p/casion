/**
 * Vietnamese texts for the menus. The app names of the fx-880BTG are those seen on the calculator;
 * the user's guides print every other menu in English only, so the rest is our own wording.
 */
const COMMON: Record<string, string> = {
  Calculate: 'Tính toán', Complex: 'Số phức', 'Base-N': 'Hệ cơ số N', Matrix: 'Ma trận', Vector: 'Vectơ', Statistics: 'Thống kê', Distribution: 'Phân phối', Spreadsheet: 'Bảng tính', Table: 'Bảng giá trị',
  'Equation/Func': 'PT/Hàm số', Equation: 'Phương trình', Inequality: 'Bất PT', Verify: 'Kiểm tra', Ratio: 'Tỉ lệ thức', 'Math Box': 'Hộp toán học',
  'Input/Output': 'Nhập/Xuất', 'Angle Unit': 'Đơn vị góc', 'Number Format': 'Dạng số', 'Engineer Symbol': 'Kí hiệu kĩ thuật', 'Fraction Result': 'Dạng phân số', 'Recurring Dec': 'Số TP tuần hoàn',
  'Decimal Mark': 'Dấu thập phân', 'Digit Separator': 'Tách nhóm số', Language: 'Ngôn ngữ', Contrast: 'Độ tương phản', Degree: 'Độ', Radian: 'Radian', Gradian: 'Grad', On: 'Bật', Off: 'Tắt', Dot: 'Dấu chấm', Comma: 'Dấu phẩy',
  'Frequency?': 'Tần số?', 'Complex Roots?': 'Nghiệm phức?', 'Light       Dark': 'Nhạt        Đậm',
  'Reset?': 'Đặt lại?', 'Setup Data': 'Cài đặt', Memory: 'Bộ nhớ', 'Initialize All': 'Tất cả', 'Reset OK?': 'Đặt lại?', '[=]  :Yes': '[=]  :Có', '[AC] :Cancel': '[AC] :Hủy', 'Reset!': 'Đã đặt lại!', 'Press [AC] key': 'Nhấn phím [AC]',
  'Hyperbolic Func': 'Hàm hypebolic', Argument: 'Argument', Conjugate: 'Liên hợp', 'Real Part': 'Phần thực', 'Imaginary Part': 'Phần ảo',
  'Define Matrix': 'Tạo ma trận', 'Edit Matrix': 'Sửa ma trận', 'Matrix Calc': 'Tính ma trận', 'Define Vector': 'Tạo vectơ', 'Edit Vector': 'Sửa vectơ', 'Vector Calc': 'Tính vectơ',
  'Number of Rows?': 'Số hàng?', 'Number of': 'Số', '     Columns?': '     cột?', '    Unknowns?': '    ẩn?', 'Dimension?': 'Số chiều?', 'Degree?': 'Bậc?',
  'Select 0~9': 'Chọn 0~9', 'Select 1~2': 'Chọn 1~2', 'Select 1~4': 'Chọn 1~4', 'Select 2~3': 'Chọn 2~3', 'Select 2~4': 'Chọn 2~4',
  Determinant: 'Định thức', Transposition: 'Chuyển vị', Identity: 'Đơn vị', 'Dot Product': 'Tích vô hướng', Angle: 'Góc', 'Unit Vector': 'Vectơ đơn vị',
  'Select Type': 'Chọn loại', Editor: 'Soạn thảo', 'Insert Row': 'Chèn hàng', 'Delete All': 'Xóa tất cả', Data: 'Dữ liệu', '1-Variable': '1 biến', '2-Variable': '2 biến', '1-Variable Calc': 'Tính 1 biến', '2-Variable Calc': 'Tính 2 biến',
  'Regression Calc': 'Tính hồi quy', 'Statistics Calc': 'Tính thống kê', Summation: 'Tổng', Variable: 'Biến', 'Norm Dist': 'PP chuẩn', Regression: 'Hồi quy',
  'Normal PD': 'Mật độ chuẩn', 'Normal CD': 'Tích lũy chuẩn', 'Inverse Normal': 'Chuẩn ngược', 'Binomial PD': 'XS nhị thức', 'Binomial CD': 'TL nhị thức', 'Poisson PD': 'XS Poisson', 'Poisson CD': 'TL Poisson', List: 'Danh sách',
  'Table Range': 'Miền bảng', Start: 'Đầu', End: 'Cuối', Step: 'Bước', 'Simul Equation': 'Hệ phương trình', Polynomial: 'Đa thức', 'No Solution': 'Vô nghiệm', 'Infinite Solution': 'Vô số nghiệm', 'No Real Roots': 'Không có n. thực', 'All Real Numbers': 'Mọi số thực',
  Universal: 'Phổ quát', Electromagnetic: 'Điện từ', 'Atomic&Nuclear': 'Nguyên tử', 'Physico-Chem': 'Hóa lí', 'Adopted Values': 'Giá trị quy ước', Other: 'Khác',
  Length: 'Chiều dài', Area: 'Diện tích', Volume: 'Thể tích', Mass: 'Khối lượng', Velocity: 'Vận tốc', Pressure: 'Áp suất', Energy: 'Năng lượng', Power: 'Công suất', Temperature: 'Nhiệt độ',
}
export function translate(s: string, _model: string): string {
  return COMMON[s] ?? COMMON[s.trim()]?.padStart(s.length - s.trim().length + COMMON[s.trim()].length) ?? s
}
