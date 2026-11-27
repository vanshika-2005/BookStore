'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  Alert,
  Tag,
  Tabs,
  Card,
  Spin,
  message,
  Switch,
  Statistic,
  Upload,
  Grid,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  PlusOutlined,
  ShoppingOutlined,
  BookOutlined,
  CheckCircleOutlined,
  DollarOutlined,
  LineChartOutlined,
  LockOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useAppSelector } from '@/store/hooks';
import { ICommercialBook, IOrder } from '@/types';
import { adminBooksService, isCanceledRequest, ordersService } from '@/lib/api';
import type { AdminBookListParams, Pagination } from '@/lib/api/types';
import AdminInventoryTable, {
  type AdminInventoryTableChange,
} from '@/components/admin/AdminInventoryTable';
import { formatCurrency } from '@/lib/currency';

const INITIAL_BOOK_QUERY: AdminBookListParams = {
  page: 1,
  pageSize: 25,
  search: '',
  stockStatus: 'all',
  sortBy: 'createdAt',
  sortOrder: 'desc',
};

const EMPTY_BOOK_PAGINATION: Pagination & { pageSize: number } = {
  page: 1,
  pageSize: 25,
  limit: 25,
  total: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

export default function AdminDashboardPage() {
  const screens = Grid.useBreakpoint();
  const { user, isAuthenticated, loading: authLoading } = useAppSelector(
    (state) => state.auth
  );

  const [activeTab, setActiveTab] = useState<'books' | 'orders'>('books');
  const [books, setBooks] = useState<ICommercialBook[]>([]);
  const [bookQuery, setBookQuery] = useState<AdminBookListParams>(INITIAL_BOOK_QUERY);
  const [bookPagination, setBookPagination] =
    useState<Pagination & { pageSize: number }>(EMPTY_BOOK_PAGINATION);
  const [bookSummary, setBookSummary] = useState({ totalBooks: 0, totalStockUnits: 0 });
  const [orders, setOrders] = useState<IOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [booksLoading, setBooksLoading] = useState(false);
  const [booksError, setBooksError] = useState<string | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);

  // Modal State for Add / Edit
  const [modalVisible, setModalVisible] = useState(false);
  const [editingBook, setEditingBook] = useState<ICommercialBook | null>(null);
  const [modalForm] = Form.useForm();
  const [modalSubmitting, setModalSubmitting] = useState(false);

  const fetchBooks = useCallback(async (query: AdminBookListParams, signal?: AbortSignal) => {
    setBooksLoading(true);
    try {
      const res = await adminBooksService.list(query, signal);
      if (signal?.aborted) return;
      if (res?.success && Array.isArray(res?.data) && res.pagination) {
        setBooks(res.data);
        setBookPagination(res.pagination);
        setBookSummary(res.summary);
        setBooksError(null);
      } else {
        throw new Error(res?.message || 'Failed to load books.');
      }
    } catch (err: unknown) {
      if (isCanceledRequest(err)) return;
      const error = err instanceof Error ? err.message : 'Failed to load books.';
      setBooksError(error);
      message.error(error);
    } finally {
      if (!signal?.aborted) setBooksLoading(false);
    }
  }, []);

  // Fetch Store Orders
  const fetchOrders = useCallback(async () => {
    try {
      const res = await ordersService.list();
      if (res?.success && Array.isArray(res?.data)) {
        setOrders(res.data);
        setOrdersError(null);
      } else {
        throw new Error(res?.message || 'Failed to load orders.');
      }
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : 'Failed to load orders.';
      setOrdersError(error);
      message.error(error);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      if (isAuthenticated && user?.role === 'admin') {
        void fetchOrders().finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    }
  }, [isAuthenticated, user?.role, authLoading, fetchOrders]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || user?.role !== 'admin') return;
    const controller = new AbortController();
    void fetchBooks(bookQuery, controller.signal);
    return () => controller.abort();
  }, [authLoading, isAuthenticated, user?.role, bookQuery, fetchBooks]);

  // Open Modal for Add
  const handleOpenAddModal = () => {
    setEditingBook(null);
    modalForm.resetFields();
    modalForm.setFieldsValue({
      price: 15.99,
      stock: 10,
      rating: 4.5,
      genre: 'Fiction',
      featured: false,
    });
    setModalVisible(true);
  };

  // Open Modal for Edit
  const handleOpenEditModal = useCallback((book: ICommercialBook) => {
    setEditingBook(book);
    modalForm.setFieldsValue({
      isbn: book.isbn,
      title: book.title,
      author: book.author,
      description: book.description,
      price: book.price,
      stock: book.stock,
      genre: book.genre,
      rating: book.rating,
      coverImage: book.coverImage,
      featured: book.featured,
    });
    setModalVisible(true);
  }, [modalForm]);

  // Submit Modal (Add or Edit)
  const handleModalSubmit = async () => {
    try {
      const values = await modalForm.validateFields();
      setModalSubmitting(true);

      if (editingBook) {
        // PATCH existing book
        const bookKey = editingBook._id || editingBook.id || editingBook.isbn;
        const res = await adminBooksService.update(bookKey, values);
        if (res?.success) {
          message.success('Book updated successfully');
          setModalVisible(false);
          void fetchBooks(bookQuery);
        }
      } else {
        // POST create book
        const res = await adminBooksService.create(values);
        if (res?.success) {
          message.success('Book created successfully in commercial catalog');
          setModalVisible(false);
          void fetchBooks(bookQuery);
        }
      }
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setModalSubmitting(false);
    }
  };

  // Delete Book
  const handleDeleteBook = useCallback(async (book: ICommercialBook) => {
    try {
      const bookKey = book._id || book.id || book.isbn;
      const res = await adminBooksService.remove(bookKey);
      if (res?.success) {
        message.success(`Deleted "${book.title}"`);
        void fetchBooks(bookQuery);
      }
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : 'Failed to delete book');
    }
  }, [bookQuery, fetchBooks]);

  const handleTableChange = useCallback<AdminInventoryTableChange>(
    (pagination, filters, sorter) => {
      const activeSorter = Array.isArray(sorter) ? sorter[0] : sorter;
      const selectedStock = Array.isArray(filters.stock) ? filters.stock[0] : undefined;
      const stockStatus =
        selectedStock === 'in-stock' ||
        selectedStock === 'low-stock' ||
        selectedStock === 'out-of-stock'
          ? selectedStock
          : 'all';

      setBookQuery((current) => ({
        ...current,
        page: pagination.current || 1,
        pageSize: pagination.pageSize || current.pageSize,
        stockStatus,
        sortBy: activeSorter?.order ? String(activeSorter.field || 'createdAt') : 'createdAt',
        sortOrder: activeSorter?.order === 'ascend' ? 'asc' : 'desc',
      }));
    },
    []
  );

  const handleCoverUpload = useCallback(async (file: File) => {
    setCoverUploading(true);
    try {
      const response = await adminBooksService.uploadCover(file);
      if (!response.success || !response.data?.url) {
        throw new Error(response.message || 'Unable to upload the cover image.');
      }
      modalForm.setFieldValue('coverImage', response.data.url);
      message.success('Cover image uploaded.');
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : 'Unable to upload the cover image.');
    } finally {
      setCoverUploading(false);
    }
    return Upload.LIST_IGNORE;
  }, [modalForm]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center">
        <Spin size="large" tip="Verifying administrator credentials..." />
      </div>
    );
  }

  // Restrict access if not logged in or not admin
  if (!isAuthenticated || user?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="space-y-4 rounded-3xl border border-gray-200/80 bg-white p-6 shadow-sm sm:p-10">
          <div className="w-14 h-14 rounded-full bg-red-50 text-red-500 flex items-center justify-center text-2xl mx-auto">
            <LockOutlined />
          </div>
          <h2 className="text-xl font-bold text-gray-900 sm:text-2xl">
            Admin Authorization Required
          </h2>
          <p className="text-sm text-gray-500 max-w-sm mx-auto">
            This dashboard is restricted to authorized bookstore administrators. Please sign in with an admin account.
          </p>

          <div className="pt-2">
            <Link href="/login">
              <Button type="primary" size="large" className="bg-violet-600 font-semibold">
                Go to Sign In
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSearch = (search: string) => {
    setBookQuery((current) => ({ ...current, page: 1, search: search.trim() }));
  };

  const totalRevenue = orders.reduce((acc, o) => acc + (o.total || 0), 0);

  // Order Table Columns
  const orderColumns: ColumnsType<IOrder> = [
    {
      title: 'Order ID',
      dataIndex: 'orderId',
      key: 'orderId',
      render: (id: string) => <span className="font-mono font-bold text-gray-800">{id}</span>,
    },
    {
      title: 'Customer Email',
      dataIndex: 'userEmail',
      key: 'userEmail',
    },
    {
      title: 'Items',
      dataIndex: 'items',
      key: 'items',
      render: (items: any[]) => (
        <span className="text-xs">
          {items.map((i) => `${i.title} (x${i.quantity})`).join(', ')}
        </span>
      ),
    },
    {
      title: 'Total Amount',
      dataIndex: 'total',
      key: 'total',
      render: (total: number) => (
        <span className="font-bold text-violet-700">{formatCurrency(total)}</span>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const color =
          status === 'delivered' ? 'green' : status === 'shipped' ? 'blue' : 'purple';
        return <Tag color={color}>{status.toUpperCase()}</Tag>;
      },
    },
    {
      title: 'Date',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) =>
        date ? new Date(date).toLocaleDateString() : 'Recent',
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 space-y-5 px-3 py-5 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-gray-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900 sm:text-3xl">
              Admin Management Dashboard
            </h1>
            <Tag color="purple" className="m-0 shrink-0 font-bold">
              ADMIN MODE
            </Tag>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            Manage book inventory, stock levels, and customer orders.
          </p>
        </div>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          size="large"
          onClick={handleOpenAddModal}
          className="w-full bg-violet-600 font-semibold hover:bg-violet-700 sm:w-auto"
        >
          Add Commercial Book
        </Button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        <Card className="min-w-0 rounded-2xl border border-gray-200/80 shadow-sm [&_.ant-card-body]:p-3 sm:[&_.ant-card-body]:p-6">
          <Statistic
            title="Inventory Titles"
            value={booksError ? '—' : bookSummary.totalBooks}
            prefix={<BookOutlined className="text-violet-600 mr-1" />}
            valueStyle={{ fontSize: 'clamp(1.25rem, 5vw, 1.75rem)' }}
          />
        </Card>
        <Card className="min-w-0 rounded-2xl border border-gray-200/80 shadow-sm [&_.ant-card-body]:p-3 sm:[&_.ant-card-body]:p-6">
          <Statistic
            title="Total Stock Units"
            value={booksError ? '—' : bookSummary.totalStockUnits}
            prefix={<ShoppingOutlined className="text-amber-500 mr-1" />}
            valueStyle={{ fontSize: 'clamp(1.25rem, 5vw, 1.75rem)' }}
          />
        </Card>
        <Card className="min-w-0 rounded-2xl border border-gray-200/80 shadow-sm [&_.ant-card-body]:p-3 sm:[&_.ant-card-body]:p-6">
          <Statistic
            title="Orders Placed"
            value={ordersError ? '—' : orders.length}
            prefix={<CheckCircleOutlined className="text-emerald-500 mr-1" />}
            valueStyle={{ fontSize: 'clamp(1.25rem, 5vw, 1.75rem)' }}
          />
        </Card>
        <Card className="min-w-0 rounded-2xl border border-gray-200/80 shadow-sm [&_.ant-card-body]:p-3 sm:[&_.ant-card-body]:p-6">
          <Statistic
            title="Order Total"
            value={ordersError ? '—' : totalRevenue}
            precision={2}
            prefix={<DollarOutlined className="text-violet-600 mr-1" />}
            valueStyle={{ fontSize: 'clamp(1.25rem, 5vw, 1.75rem)' }}
          />
        </Card>
      </div>

      {/* Tabs */}
      <div className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-gray-200/80 bg-white p-3 shadow-sm sm:p-6">
        <Tabs
          activeKey={activeTab}
          tabBarGutter={screens.md ? 24 : 12}
          onChange={(k) => setActiveTab(k as 'books' | 'orders')}
          items={[
            {
              key: 'books',
              label: (
                <span className="flex items-center gap-1.5 font-bold">
                  <BookOutlined />
                  <span className="sm:hidden">Books ({bookPagination.total})</span>
                  <span className="hidden sm:inline">Book Inventory ({bookPagination.total})</span>
                </span>
              ),
            },
            {
              key: 'orders',
              label: (
                <span className="flex items-center gap-1.5 font-bold">
                  <LineChartOutlined />
                  <span className="sm:hidden">Orders ({orders.length})</span>
                  <span className="hidden sm:inline">Customer Orders ({orders.length})</span>
                </span>
              ),
            },
          ]}
        />

        {activeTab === 'books' ? (
          booksError ? (
            <Alert
              type="error"
              showIcon
              message="Commercial inventory unavailable"
              description={booksError}
              action={
                <Button size="small" onClick={() => void fetchBooks(bookQuery)}>
                  Retry
                </Button>
              }
            />
          ) : (
            <>
              <div className="mb-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Input.Search
                  allowClear
                  placeholder="Search title, author, or ISBN"
                  onSearch={handleSearch}
                  className="w-full sm:max-w-md"
                />
                <span className="text-xs text-gray-500 sm:shrink-0">
                  Showing {books.length} rows per page; {bookPagination.total} books total
                </span>
              </div>
              <AdminInventoryTable
                books={books}
                loading={booksLoading}
                pagination={bookPagination}
                query={bookQuery}
                onChange={handleTableChange}
                onEdit={handleOpenEditModal}
                onDelete={handleDeleteBook}
              />
            </>
          )
        ) : (
          ordersError ? (
          <Alert
            type="error"
            showIcon
            message="Customer orders unavailable"
            description={ordersError}
            action={<Button size="small" onClick={() => void fetchOrders()}>Retry</Button>}
          />
          ) : (
          <Table
            columns={orderColumns}
            dataSource={orders}
            rowKey={(o) => o.orderId || o._id || ''}
            pagination={{ pageSize: 8 }}
            scroll={{ x: 800 }}
          />
          )
        )}
      </div>

      {/* Add / Edit Book Modal */}
      <Modal
        title={editingBook ? 'Edit Commercial Book' : 'Add New Commercial Book'}
        open={modalVisible}
        onOk={handleModalSubmit}
        onCancel={() => setModalVisible(false)}
        confirmLoading={modalSubmitting}
        okText={editingBook ? 'Save Changes' : 'Create Book'}
        okButtonProps={{ className: 'bg-violet-600' }}
        width={screens.xs ? 'calc(100vw - 24px)' : 600}
      >
        <Form form={modalForm} layout="vertical" className="space-y-3 pt-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Form.Item
              name="isbn"
              label="ISBN"
              rules={[{ required: true, message: 'ISBN is required' }]}
            >
              <Input placeholder="978-0-1234-5678-9" disabled={!!editingBook} />
            </Form.Item>

            <Form.Item
              name="genre"
              label="Genre"
              rules={[{ required: true, message: 'Genre is required' }]}
            >
              <Select
                options={[
                  { value: 'Fiction', label: 'Fiction' },
                  { value: 'Science Fiction', label: 'Science Fiction' },
                  { value: 'Self-Help', label: 'Self-Help' },
                  { value: 'Mystery', label: 'Mystery' },
                  { value: 'Science', label: 'Science' },
                  { value: 'History', label: 'History' },
                  { value: 'Biography', label: 'Biography' },
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="title"
            label="Book Title"
            rules={[{ required: true, message: 'Title is required' }]}
          >
            <Input placeholder="e.g. Atomic Habits" />
          </Form.Item>

          <Form.Item
            name="author"
            label="Author"
            rules={[{ required: true, message: 'Author is required' }]}
          >
            <Input placeholder="e.g. James Clear" />
          </Form.Item>

          <Form.Item name="description" label="Description">
            <Input.TextArea rows={3} placeholder="Book summary or synopsis..." />
          </Form.Item>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Form.Item
              name="price"
              label="Price ($)"
              rules={[{ required: true, message: 'Price is required' }]}
            >
              <InputNumber min={0.5} step={0.5} className="w-full" />
            </Form.Item>

            <Form.Item
              name="stock"
              label="Stock Units"
              rules={[{ required: true, message: 'Stock is required' }]}
            >
              <InputNumber min={0} step={1} className="w-full" />
            </Form.Item>

            <Form.Item name="rating" label="Rating (0 - 5)">
              <InputNumber min={0} max={5} step={0.1} className="w-full" />
            </Form.Item>
          </div>

          <Form.Item label="Upload cover image">
            <Upload
              accept="image/jpeg,image/png,image/webp"
              maxCount={1}
              showUploadList={false}
              beforeUpload={handleCoverUpload}
            >
              <Button
                icon={<UploadOutlined />}
                loading={coverUploading}
                className="h-auto max-w-full whitespace-normal py-2 text-left"
              >
                Upload image (JPEG, PNG, or WebP; max 5 MB)
              </Button>
            </Upload>
          </Form.Item>

          <Form.Item name="coverImage" label="Cover image (stored in MongoDB)">
            <Input readOnly placeholder="Upload a cover image above" />
          </Form.Item>

          <Form.Item name="featured" label="Featured on Home Page" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
