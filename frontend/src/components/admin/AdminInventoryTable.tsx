'use client';

import React, { memo, Profiler, useCallback, useMemo } from 'react';
import type { ProfilerOnRenderCallback } from 'react';
import { Button, Popconfirm, Table, Tag } from 'antd';
import type { TableProps } from 'antd';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import BookCoverImage from '@/components/books/BookCoverImage';
import { formatCurrency } from '@/lib/currency';
import type { ICommercialBook } from '@/types';
import type { AdminBookListParams, Pagination } from '@/lib/api/types';

export type AdminInventoryTableChange = NonNullable<
  TableProps<ICommercialBook>['onChange']
>;

interface AdminInventoryTableProps {
  books: ICommercialBook[];
  loading: boolean;
  pagination: Pagination & { pageSize: number };
  query: AdminBookListParams;
  onChange: AdminInventoryTableChange;
  onEdit: (book: ICommercialBook) => void;
  onDelete: (book: ICommercialBook) => void;
}

const BookIdentityCell = memo(function BookIdentityCell({
  book,
}: {
  book: ICommercialBook;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded border border-gray-200 bg-stone-100">
        <BookCoverImage
          src={book.coverImage}
          title={book.title}
          author={book.author}
          className="h-full w-full object-contain"
        />
      </div>
      <div className="min-w-0">
        <div className="line-clamp-2 text-sm font-bold text-gray-900">{book.title}</div>
        <div className="truncate text-xs text-gray-500">By {book.author}</div>
        <div className="truncate text-[10px] font-mono text-purple-700">
          ISBN: {book.isbn || 'Not set'}
        </div>
      </div>
    </div>
  );
});

const StockIndicator = memo(function StockIndicator({ stock }: { stock: number }) {
  const status = stock <= 0 ? 'Out of stock' : stock <= 5 ? 'Low stock' : 'In stock';
  const color = stock <= 0 ? 'red' : stock <= 5 ? 'orange' : 'green';
  return <Tag color={color}>{`${status} (${stock})`}</Tag>;
});

const BookActions = memo(function BookActions({
  book,
  onEdit,
  onDelete,
}: {
  book: ICommercialBook;
  onEdit: (book: ICommercialBook) => void;
  onDelete: (book: ICommercialBook) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button size="small" icon={<EditOutlined />} onClick={() => onEdit(book)}>
        Edit
      </Button>
      <Popconfirm
        title="Delete Book"
        description={`Remove "${book.title}" from catalog?`}
        onConfirm={() => onDelete(book)}
        okText="Delete"
        cancelText="Cancel"
        okButtonProps={{ danger: true }}
      >
        <Button size="small" danger icon={<DeleteOutlined />} aria-label={`Delete ${book.title}`} />
      </Popconfirm>
    </div>
  );
});

const AdminInventoryTable = memo(function AdminInventoryTable({
  books,
  loading,
  pagination,
  query,
  onChange,
  onEdit,
  onDelete,
}: AdminInventoryTableProps) {
  const columns = useMemo<ColumnsType<ICommercialBook>>(
    () => [
      {
        title: 'Cover & Title',
        dataIndex: 'title',
        key: 'title',
        sorter: true,
        sortOrder:
          query.sortBy === 'title'
            ? query.sortOrder === 'asc'
              ? 'ascend'
              : 'descend'
            : null,
        render: (_value, book) => <BookIdentityCell book={book} />,
      },
      {
        title: 'Genre',
        dataIndex: 'genre',
        key: 'genre',
        sorter: true,
        sortOrder:
          query.sortBy === 'genre'
            ? query.sortOrder === 'asc'
              ? 'ascend'
              : 'descend'
            : null,
        render: (genre: string) => <Tag color="blue">{genre || 'Uncategorized'}</Tag>,
      },
      {
        title: 'Price',
        dataIndex: 'price',
        key: 'price',
        sorter: true,
        sortOrder:
          query.sortBy === 'price'
            ? query.sortOrder === 'asc'
              ? 'ascend'
              : 'descend'
            : null,
        render: (price?: number) =>
          typeof price === 'number' ? (
            <span className="font-bold">{formatCurrency(price)}</span>
          ) : (
            <span className="text-gray-400">—</span>
          ),
      },
      {
        title: 'Stock',
        dataIndex: 'stock',
        key: 'stock',
        sorter: true,
        filters: [
          { text: 'In stock', value: 'in-stock' },
          { text: 'Low stock (1-5)', value: 'low-stock' },
          { text: 'Out of stock', value: 'out-of-stock' },
        ],
        filteredValue:
          !query.stockStatus || query.stockStatus === 'all'
            ? null
            : [query.stockStatus],
        sortOrder:
          query.sortBy === 'stock'
            ? query.sortOrder === 'asc'
              ? 'ascend'
              : 'descend'
            : null,
        render: (stock = 0) => <StockIndicator stock={stock} />,
      },
      {
        title: 'Rating',
        dataIndex: 'rating',
        key: 'rating',
        render: (rating?: number) => <span>★ {rating ?? '—'}</span>,
      },
      {
        title: 'Featured',
        dataIndex: 'featured',
        key: 'featured',
        render: (featured?: boolean) => (
          <Tag color={featured ? 'gold' : 'default'}>
            {featured ? 'Featured' : 'Standard'}
          </Tag>
        ),
      },
      {
        title: 'Actions',
        key: 'actions',
        render: (_value, book) => (
          <BookActions book={book} onEdit={onEdit} onDelete={onDelete} />
        ),
      },
    ],
    [onDelete, onEdit, query.sortBy, query.sortOrder, query.stockStatus]
  );

  const onProfile: ProfilerOnRenderCallback = useCallback(
    (id, phase, actualDuration, baseDuration) => {
      if (process.env.NODE_ENV === 'development') {
        console.info(
          `[admin-profiler] ${id} phase=${phase} rows=${books.length} actual=${actualDuration.toFixed(2)}ms base=${baseDuration.toFixed(2)}ms`
        );
      }
    },
    [books.length]
  );

  return (
    <Profiler id="AdminInventoryTable" onRender={onProfile}>
      <Table<ICommercialBook>
        columns={columns}
        dataSource={books}
        rowKey={(book) => book._id || book.isbn || book.id || ''}
        loading={loading}
        onChange={onChange}
        pagination={{
          current: pagination.page,
          pageSize: pagination.pageSize,
          total: pagination.total,
          showSizeChanger: true,
          pageSizeOptions: ['10', '25', '50', '100'],
          showTotal: (total, range) => `${range[0]}-${range[1]} of ${total} books`,
        }}
        scroll={{ x: 1000 }}
      />
    </Profiler>
  );
});

export default AdminInventoryTable;
